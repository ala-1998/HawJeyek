import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:geolocator/geolocator.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../../core/network/socket_service.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../chat/presentation/screens/chat_screen.dart';
import '../../data/repositories/courier_repository.dart';

enum DeliveryStep { toStore, atStore, toCustomer, delivered }

class ActiveDeliveryScreen extends StatefulWidget {
  const ActiveDeliveryScreen({super.key});

  @override
  State<ActiveDeliveryScreen> createState() => _ActiveDeliveryScreenState();
}

class _ActiveDeliveryScreenState extends State<ActiveDeliveryScreen> {
  final CourierRepository _repository = CourierRepository();
  final SocketService _socket = SocketService.instance;

  Timer? _locationTimer;
  Timer? _countdownTimer;

  bool _loading = true;
  Map<String, dynamic>? _order;
  String? _error;
  DeliveryStep _step = DeliveryStep.toStore;
  bool _busy = false;

  DateTime? _readyAt;
  Duration _remaining = Duration.zero;
  bool _readyNotifiedLocally = false;

  bool get _isDepot {
    final store = _order?['storeId'];
    if (store is! Map) return false;
    final type = store['type']?.toString() ?? 'restaurant';
    final ownerId = store['ownerId'];
    return type != 'restaurant' || ownerId == null;
  }

  @override
  void initState() {
    super.initState();
    _loadOrder();
    _attachSocketListeners();
  }

  @override
  void dispose() {
    final orderId = _order?['_id']?.toString();
    if (orderId != null && orderId.isNotEmpty) {
      _socket.leaveOrderRoom(orderId);
    }
    _locationTimer?.cancel();
    _countdownTimer?.cancel();
    _socket.socket?.off('order_ready_at');
    _socket.socket?.off('order_status');
    super.dispose();
  }

  void _attachSocketListeners() {
    _socket.socket?.on('order_ready_at', (data) {
      try {
        final map = Map<String, dynamic>.from(data as Map);
        final orderId = map['orderId']?.toString();
        if (orderId != _order?['_id']?.toString()) return;
        if (!mounted) return;

        final readyAt = DateTime.tryParse(map['readyAt']?.toString() ?? '');
        setState(() {
          _readyAt = readyAt;
          _order = {
            ...?_order,
            'readyAt': map['readyAt'],
            'prepTimeMinutes': map['prepTimeMinutes'],
          };
          _readyNotifiedLocally = false;
        });
        _startCountdown();
      } catch (_) {}
    });

    _socket.socket?.on('order_status', (data) {
      try {
        final map = Map<String, dynamic>.from(data as Map);
        final orderId = map['orderId']?.toString();
        final newStatus = map['status']?.toString();
        if (orderId != _order?['_id']?.toString() || newStatus == null) return;
        if (!mounted) return;

        setState(() {
          _order = {...?_order, 'status': newStatus};
          _step = _stepFromStatus(newStatus);
        });

        if (newStatus == 'ACCEPTED_BY_RESTAURANT') {
          _startCountdown();
        }
      } catch (_) {}
    });
  }

  Future<void> _loadOrder() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final data = await _repository.fetchActiveOrder();
      if (!mounted) return;
      if (data == null) {
        setState(() {
          _loading = false;
          _error = 'Aucune course active.';
        });
        return;
      }
      _order = data;
      _step = _stepFromStatus(data['status']?.toString() ?? '');

      final orderIdStr = data['_id']?.toString();
      if (orderIdStr != null && orderIdStr.isNotEmpty) {
        _socket.joinOrderRoom(orderIdStr);
      }

      final readyAtStr = data['readyAt']?.toString();
      if (readyAtStr != null && readyAtStr.isNotEmpty) {
        _readyAt = DateTime.tryParse(readyAtStr);
      }

      _loading = false;
      setState(() {});
      _startLocationTracking();
      _startCountdown();
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.toString();
        _loading = false;
      });
    }
  }

  DeliveryStep _stepFromStatus(String status) {
    switch (status) {
      case 'DRIVER_ACCEPTED':
      case 'ACCEPTED_BY_RESTAURANT':
        return DeliveryStep.toStore;
      case 'ARRIVED_AT_STORE':
        return DeliveryStep.atStore;
      case 'PICKED_UP':
        return DeliveryStep.toCustomer;
      case 'DELIVERED':
        return DeliveryStep.delivered;
      default:
        return DeliveryStep.toStore;
    }
  }

  void _startCountdown() {
    _countdownTimer?.cancel();
    _tick();
    _countdownTimer = Timer.periodic(
      const Duration(seconds: 1),
          (_) => _tick(),
    );
  }

  void _tick() {
    if (_readyAt == null) return;
    final remaining = _readyAt!.difference(DateTime.now());
    if (!mounted) return;
    setState(() => _remaining = remaining);

    if (!_readyNotifiedLocally &&
        remaining.inSeconds <= 300 &&
        remaining.inSeconds > 0) {
      _readyNotifiedLocally = true;
      HapticFeedback.heavyImpact();
      HapticFeedback.mediumImpact();
    }
  }

  bool get _waitingForRestaurant {
    if (_isDepot) return false;
    final status = _order?['status']?.toString() ?? '';
    return status == 'DRIVER_ACCEPTED';
  }

  Future<void> _startLocationTracking() async {
    try {
      var perm = await Geolocator.checkPermission();
      if (perm == LocationPermission.denied) {
        perm = await Geolocator.requestPermission();
      }
      if (perm == LocationPermission.denied ||
          perm == LocationPermission.deniedForever) {
        return;
      }
      await _emitPosition();
      _locationTimer?.cancel();
      _locationTimer = Timer.periodic(
        const Duration(seconds: 5),
            (_) => _emitPosition(),
      );
    } catch (_) {}
  }

  Future<void> _emitPosition() async {
    if (_order == null) return;
    try {
      final pos = await Geolocator.getCurrentPosition(
        desiredAccuracy: LocationAccuracy.high,
      );
      _socket.emitCourierLocation(
        orderId: _order!['_id'].toString(),
        lat: pos.latitude,
        lng: pos.longitude,
        heading: pos.heading,
      );
    } catch (_) {}
  }

  Future<void> _confirmStep() async {
    if (_busy) return;

    if (_waitingForRestaurant) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Veuillez attendre la confirmation du restaurant avant de partir.',
          ),
          backgroundColor: AppColors.warning,
        ),
      );
      return;
    }

    setState(() => _busy = true);

    final orderId = _order!['_id'].toString();
    final next = _nextStatus(_step);

    try {
      await _repository.patchOrderStatus(orderId, next);
      if (!mounted) return;
      setState(() {
        _step = _stepFromStatus(next);
        _order = {..._order!, 'status': next};
        _busy = false;
      });

      if (_step == DeliveryStep.delivered) {
        _locationTimer?.cancel();
        _countdownTimer?.cancel();
        if (!mounted) return;
        Navigator.of(context).pop();
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Livraison terminée ! 🎉'),
            backgroundColor: AppColors.success,
          ),
        );
      }
    } catch (e) {
      if (!mounted) return;
      setState(() => _busy = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('Erreur : $e'),
          backgroundColor: AppColors.danger,
        ),
      );
    }
  }

  String _nextStatus(DeliveryStep step) {
    switch (step) {
      case DeliveryStep.toStore:
        return 'ARRIVED_AT_STORE';
      case DeliveryStep.atStore:
        return 'PICKED_UP';
      case DeliveryStep.toCustomer:
        return 'DELIVERED';
      case DeliveryStep.delivered:
        return 'DELIVERED';
    }
  }

  String _nextLabel(DeliveryStep step) {
    final isDepot = _isDepot;
    switch (step) {
      case DeliveryStep.toStore:
        return isDepot
            ? 'Je suis arrivé au dépôt'
            : 'Je suis arrivé au restaurant';
      case DeliveryStep.atStore:
        return 'J\'ai récupéré la commande';
      case DeliveryStep.toCustomer:
        return 'J\'ai livré la commande';
      case DeliveryStep.delivered:
        return 'Terminée';
    }
  }

  Future<void> _callPhone(String? phone) async {
    if (phone == null || phone.isEmpty) return;
    final uri = Uri(scheme: 'tel', path: phone);
    if (await canLaunchUrl(uri)) await launchUrl(uri);
  }

  Future<void> _openMaps(double lat, double lng) async {
    final uri = Uri.parse('google.navigation:q=$lat,$lng&mode=d');
    final fallback = Uri.parse(
      'https://www.google.com/maps/dir/?api=1&destination=$lat,$lng',
    );
    if (await canLaunchUrl(uri)) {
      await launchUrl(uri);
    } else {
      await launchUrl(fallback, mode: LaunchMode.externalApplication);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return const Scaffold(
        backgroundColor: AppColors.bg,
        body: Center(
          child: CircularProgressIndicator(color: AppColors.orangeDark),
        ),
      );
    }
    if (_error != null) {
      return Scaffold(
        backgroundColor: AppColors.bg,
        appBar: AppBar(
          backgroundColor: AppColors.bg,
          leading: IconButton(
            icon: const Icon(Icons.arrow_back_rounded),
            onPressed: () => Navigator.of(context).pop(),
          ),
          title: const Text(
            'Course active',
            style: TextStyle(fontWeight: FontWeight.w900),
          ),
        ),
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Container(
                  padding: const EdgeInsets.all(24),
                  decoration: BoxDecoration(
                    color: AppColors.yellow.withOpacity(0.15),
                    shape: BoxShape.circle,
                  ),
                  child: const Icon(
                    Icons.info_outline_rounded,
                    size: 48,
                    color: AppColors.orangeDark,
                  ),
                ),
                const SizedBox(height: 16),
                Text(
                  _error!,
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                const SizedBox(height: 24),
                AppGradientButton(
                  label: 'Réessayer',
                  icon: Icons.refresh_rounded,
                  onPressed: _loadOrder,
                ),
              ],
            ),
          ),
        ),
      );
    }

    final order = _order!;
    final store = order['storeId'] as Map<String, dynamic>? ?? {};
    final customer = order['customerId'] as Map<String, dynamic>? ?? {};
    final addr = order['deliveryAddress'] as Map<String, dynamic>? ?? {};

    final storePhone = store['phone']?.toString();
    final customerPhone = customer['phone']?.toString();
    final coords = store['location']?['coordinates'] as List?;
    final storeLat = (coords?[1] as num?)?.toDouble() ?? 0;
    final storeLng = (coords?[0] as num?)?.toDouble() ?? 0;
    final customerLat = (addr['lat'] as num?)?.toDouble() ?? 0;
    final customerLng = (addr['lng'] as num?)?.toDouble() ?? 0;

    final goToCustomer =
        _step == DeliveryStep.toCustomer || _step == DeliveryStep.delivered;
    final targetLat = goToCustomer ? customerLat : storeLat;
    final targetLng = goToCustomer ? customerLng : storeLng;

    final isDepot = _isDepot;
    final orderIdStr = order['_id']?.toString() ?? '';
    final customerName = customer['name']?.toString() ?? 'Client';

    return Scaffold(
      backgroundColor: AppColors.bg,
      body: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 12, 20, 8),
              child: Row(
                children: [
                  IconButton(
                    onPressed: () => Navigator.of(context).pop(),
                    icon: const Icon(Icons.arrow_back_rounded),
                    style: IconButton.styleFrom(
                      backgroundColor: Colors.white,
                      padding: const EdgeInsets.all(10),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'Course en cours',
                          style: TextStyle(
                            fontWeight: FontWeight.w900,
                            fontSize: 17,
                          ),
                        ),
                        Text(
                          'Réf. ${order['reference']}',
                          style: const TextStyle(
                            fontSize: 12,
                            color: AppColors.textTertiary,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),

            if (_waitingForRestaurant) _WaitingBanner(),

            if (!isDepot &&
                _step == DeliveryStep.toStore &&
                _readyAt != null)
              _CountdownBanner(
                remaining: _remaining,
                prepTimeMinutes:
                (order['prepTimeMinutes'] as num?)?.toInt() ?? 0,
              ),

            if (isDepot && _step == DeliveryStep.toStore)
              _DepotBanner(storeName: store['name']?.toString() ?? 'Dépôt'),

            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 20),
              child: _StepProgress(
                currentStep: _step,
                isDepot: isDepot,
              ),
            ),
            const SizedBox(height: 16),

            Expanded(
              child: ListView(
                padding: const EdgeInsets.symmetric(horizontal: 20),
                children: [
                  _StepDetail(
                    step: _step,
                    isDepot: isDepot,
                    orderId: orderIdStr,
                    storeName: store['name']?.toString() ?? 'Commerce',
                    storeAddress: store['address']?.toString() ?? '',
                    customerName: customerName,
                    customerAddress: addr['address']?.toString() ?? '',
                    customerPhone: customerPhone ?? '',
                    onCallStore: () => _callPhone(storePhone),
                    onCallCustomer: () => _callPhone(customerPhone),
                    onOpenMaps: () => _openMaps(targetLat, targetLng),
                  ),
                ],
              ),
            ),

            SafeArea(
              top: false,
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: _buildActionButton(),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildActionButton() {
    if (_waitingForRestaurant) {
      return Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: AppColors.warning.withOpacity(0.12),
          borderRadius: BorderRadius.circular(AppRadius.md),
        ),
        child: const Row(
          children: [
            SizedBox(
              width: 20,
              height: 20,
              child: CircularProgressIndicator(
                strokeWidth: 2.4,
                color: AppColors.warning,
              ),
            ),
            SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'En attente du restaurant',
                    style: TextStyle(
                      fontWeight: FontWeight.w900,
                      fontSize: 14,
                      color: AppColors.warning,
                    ),
                  ),
                  Text(
                    'Vous pourrez partir une fois confirmée.',
                    style: TextStyle(
                      fontSize: 11.5,
                      color: AppColors.textSecondary,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      );
    }

    return AppGradientButton(
      label: _nextLabel(_step),
      icon: _step == DeliveryStep.delivered
          ? null
          : Icons.check_circle_rounded,
      onPressed: _step == DeliveryStep.delivered || _busy
          ? null
          : _confirmStep,
    );
  }
}

// ---------- Waiting Banner ----------

class _WaitingBanner extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.fromLTRB(20, 0, 20, 12),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        gradient: LinearGradient(
          colors: [
            AppColors.warning.withOpacity(0.15),
            AppColors.warning.withOpacity(0.08),
          ],
        ),
        borderRadius: BorderRadius.circular(AppRadius.lg),
        border: Border.all(color: AppColors.warning.withOpacity(0.3)),
      ),
      child: Row(
        children: [
          Container(
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(12),
            ),
            child: const Icon(
              Icons.hourglass_top_rounded,
              color: AppColors.warning,
              size: 22,
            ),
          ),
          const SizedBox(width: 12),
          const Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Le restaurant prépare',
                  style: TextStyle(
                    fontWeight: FontWeight.w900,
                    fontSize: 14.5,
                  ),
                ),
                SizedBox(height: 2),
                Text(
                  'Nous vous informerons dès que prête.',
                  style: TextStyle(
                    fontSize: 12,
                    color: AppColors.textSecondary,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

// ---------- Depot Banner ----------

class _DepotBanner extends StatelessWidget {
  final String storeName;

  const _DepotBanner({required this.storeName});

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.fromLTRB(20, 0, 20, 12),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        gradient: LinearGradient(
          colors: [
            AppColors.success.withOpacity(0.15),
            AppColors.success.withOpacity(0.08),
          ],
        ),
        borderRadius: BorderRadius.circular(AppRadius.lg),
        border: Border.all(color: AppColors.success.withOpacity(0.3)),
      ),
      child: Row(
        children: [
          Container(
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(12),
            ),
            child: const Icon(
              Icons.storefront_rounded,
              color: AppColors.success,
              size: 22,
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Prêt à récupérer',
                  style: TextStyle(
                    fontWeight: FontWeight.w900,
                    fontSize: 14.5,
                    color: AppColors.success,
                  ),
                ),
                Text(
                  'Allez directement à $storeName.',
                  style: const TextStyle(
                    fontSize: 12,
                    color: AppColors.textSecondary,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

// ---------- Countdown Banner ----------

class _CountdownBanner extends StatelessWidget {
  final Duration remaining;
  final int prepTimeMinutes;

  const _CountdownBanner({
    required this.remaining,
    required this.prepTimeMinutes,
  });

  @override
  Widget build(BuildContext context) {
    final seconds = remaining.inSeconds;
    final isReady = seconds <= 0;
    final isSoon = seconds > 0 && seconds <= 300;

    Color color;
    IconData icon;
    String title;
    String subtitle;

    if (isReady) {
      color = AppColors.success;
      icon = Icons.check_circle_rounded;
      title = 'Commande prête !';
      subtitle = 'Vous pouvez récupérer la commande.';
    } else if (isSoon) {
      color = AppColors.orangeDark;
      icon = Icons.notifications_active_rounded;
      title = 'Bientôt prête';
      subtitle = 'Soyez prêt à récupérer.';
    } else {
      color = AppColors.info;
      icon = Icons.timer_rounded;
      title = 'En préparation';
      subtitle = 'Préparation : $prepTimeMinutes min';
    }

    return AnimatedContainer(
      duration: const Duration(milliseconds: 250),
      margin: const EdgeInsets.fromLTRB(20, 0, 20, 12),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        gradient: LinearGradient(
          colors: [
            color.withOpacity(0.15),
            color.withOpacity(0.08),
          ],
        ),
        borderRadius: BorderRadius.circular(AppRadius.lg),
        border: Border.all(color: color.withOpacity(0.3)),
      ),
      child: Row(
        children: [
          Container(
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(12),
            ),
            child: Icon(icon, color: color, size: 24),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: TextStyle(
                    fontWeight: FontWeight.w900,
                    fontSize: 14.5,
                    color: color,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  subtitle,
                  style: const TextStyle(
                    fontSize: 12,
                    color: AppColors.textSecondary,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
            ),
          ),
          if (!isReady) ...[
            const SizedBox(width: 8),
            _CountdownChip(remaining: remaining, color: color),
          ],
        ],
      ),
    );
  }
}

class _CountdownChip extends StatelessWidget {
  final Duration remaining;
  final Color color;

  const _CountdownChip({required this.remaining, required this.color});

  @override
  Widget build(BuildContext context) {
    final m = remaining.inMinutes;
    final s = remaining.inSeconds % 60;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        color: Colors.black,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Text(
        '${m.toString().padLeft(2, '0')}:${s.toString().padLeft(2, '0')}',
        style: TextStyle(
          color: color == AppColors.info ? AppColors.yellow : color,
          fontWeight: FontWeight.w900,
          fontSize: 16,
          fontFeatures: const [FontFeature.tabularFigures()],
        ),
      ),
    );
  }
}

// ---------- Step Progress ----------

class _StepProgress extends StatelessWidget {
  final DeliveryStep currentStep;
  final bool isDepot;

  const _StepProgress({
    required this.currentStep,
    required this.isDepot,
  });

  @override
  Widget build(BuildContext context) {
    final steps = [
      (
      icon: Icons.storefront_rounded,
      label: isDepot ? 'Dépôt' : 'Resto',
      ),
      (icon: Icons.shopping_bag_rounded, label: 'Récupérer'),
      (icon: Icons.delivery_dining_rounded, label: 'Livrer'),
      (icon: Icons.check_circle_rounded, label: 'Fait'),
    ];
    final current = DeliveryStep.values.indexOf(currentStep);

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(AppRadius.lg),
      ),
      child: Row(
        children: List.generate(steps.length, (i) {
          final done = i <= current;
          final active = i == current;

          return Expanded(
            child: Column(
              children: [
                Row(
                  children: [
                    if (i > 0)
                      Expanded(
                        child: Container(
                          height: 2,
                          color: done
                              ? AppColors.orangeDark
                              : Colors.grey.shade200,
                        ),
                      ),
                    AnimatedContainer(
                      duration: const Duration(milliseconds: 250),
                      padding: const EdgeInsets.all(9),
                      decoration: BoxDecoration(
                        gradient: active ? AppColors.brandGradient : null,
                        color: done && !active
                            ? AppColors.orangeDark
                            : (active ? null : AppColors.surface),
                        shape: BoxShape.circle,
                        boxShadow: active ? AppShadow.yellowGlow : null,
                      ),
                      child: Icon(
                        steps[i].icon,
                        size: 16,
                        color: active
                            ? Colors.black
                            : (done ? Colors.white : AppColors.textTertiary),
                      ),
                    ),
                    if (i < steps.length - 1)
                      Expanded(
                        child: Container(
                          height: 2,
                          color: i < current
                              ? AppColors.orangeDark
                              : Colors.grey.shade200,
                        ),
                      ),
                  ],
                ),
                const SizedBox(height: 6),
                Text(
                  steps[i].label,
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: active ? FontWeight.w900 : FontWeight.w600,
                    color: active
                        ? AppColors.orangeDark
                        : AppColors.textSecondary,
                  ),
                ),
              ],
            ),
          );
        }),
      ),
    );
  }
}

// ---------- Step Detail ----------

class _StepDetail extends StatelessWidget {
  final DeliveryStep step;
  final bool isDepot;
  final String orderId;
  final String storeName;
  final String storeAddress;
  final String customerName;
  final String customerAddress;
  final String customerPhone;
  final VoidCallback onCallStore;
  final VoidCallback onCallCustomer;
  final VoidCallback onOpenMaps;

  const _StepDetail({
    required this.step,
    required this.isDepot,
    required this.orderId,
    required this.storeName,
    required this.storeAddress,
    required this.customerName,
    required this.customerAddress,
    required this.customerPhone,
    required this.onCallStore,
    required this.onCallCustomer,
    required this.onOpenMaps,
  });

  @override
  Widget build(BuildContext context) {
    String title;
    String subtitle;
    IconData icon;
    Color color;

    switch (step) {
      case DeliveryStep.toStore:
        title = isDepot
            ? 'Direction le dépôt'
            : 'Direction le restaurant';
        subtitle = storeName;
        icon = Icons.storefront_rounded;
        color = AppColors.orangeDark;
        break;
      case DeliveryStep.atStore:
        title = 'Récupérez la commande';
        subtitle = isDepot
            ? 'Au dépôt : $storeName'
            : 'Au comptoir de $storeName';
        icon = Icons.shopping_bag_rounded;
        color = AppColors.warning;
        break;
      case DeliveryStep.toCustomer:
        title = 'Direction le client';
        subtitle = customerName;
        icon = Icons.delivery_dining_rounded;
        color = AppColors.info;
        break;
      case DeliveryStep.delivered:
        title = 'Livraison terminée';
        subtitle = 'Merci !';
        icon = Icons.check_circle_rounded;
        color = AppColors.success;
        break;
    }

    final toCustomer =
        step == DeliveryStep.toCustomer || step == DeliveryStep.delivered;
    final address = toCustomer ? customerAddress : storeAddress;
    final phoneAction = toCustomer ? onCallCustomer : onCallStore;

    final phoneLabel = toCustomer
        ? 'Appeler le client'
        : (isDepot ? 'Appeler le dépôt' : 'Appeler le restaurant');

    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(AppRadius.lg),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: color.withOpacity(0.12),
                  borderRadius: BorderRadius.circular(14),
                ),
                child: Icon(icon, color: color, size: 26),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: const TextStyle(
                        fontWeight: FontWeight.w900,
                        fontSize: 16,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      subtitle,
                      style: const TextStyle(
                        fontSize: 13,
                        color: AppColors.textSecondary,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
          if (address.isNotEmpty)
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: AppColors.bg,
                borderRadius: BorderRadius.circular(AppRadius.md),
              ),
              child: Row(
                children: [
                  const Icon(
                    Icons.location_on_outlined,
                    size: 18,
                    color: AppColors.textSecondary,
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      address,
                      style: const TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          const SizedBox(height: 16),

          // ========== BOUTON CHAT (TOUJOURS VISIBLE) ==========
          SizedBox(
            width: double.infinity,
            height: 48,
            child: OutlinedButton.icon(
              onPressed: () {
                Navigator.of(context).push(
                  MaterialPageRoute(
                    builder: (_) => ChatScreen(
                      orderId: orderId,
                      otherName: customerName,
                      otherRole: 'client',
                      otherPhone: customerPhone,
                    ),
                  ),
                );
              },
              icon: const Icon(Icons.chat_bubble_rounded, size: 18),
              label: const Text('Discuter avec le client'),
              style: OutlinedButton.styleFrom(
                foregroundColor: AppColors.orangeDark,
                side: const BorderSide(
                  color: AppColors.orangeDark,
                  width: 1.5,
                ),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(AppRadius.md),
                ),
                textStyle: const TextStyle(
                  fontWeight: FontWeight.w800,
                  fontSize: 13,
                ),
              ),
            ),
          ),
          const SizedBox(height: 10),

          Row(
            children: [
              Expanded(
                child: SizedBox(
                  height: 50,
                  child: OutlinedButton.icon(
                    onPressed: phoneAction,
                    icon: const Icon(Icons.phone_rounded, size: 18),
                    label: Text(phoneLabel),
                    style: OutlinedButton.styleFrom(
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(AppRadius.md),
                      ),
                      foregroundColor: AppColors.textPrimary,
                      side: BorderSide(color: Colors.grey.shade300),
                      textStyle: const TextStyle(
                        fontWeight: FontWeight.w800,
                        fontSize: 13,
                      ),
                    ),
                  ),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: SizedBox(
                  height: 50,
                  child: ElevatedButton.icon(
                    onPressed: onOpenMaps,
                    icon: const Icon(Icons.navigation_rounded, size: 18),
                    label: const Text('Naviguer'),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: Colors.black,
                      foregroundColor: AppColors.yellow,
                      elevation: 0,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(AppRadius.md),
                      ),
                      textStyle: const TextStyle(
                        fontWeight: FontWeight.w800,
                        fontSize: 13,
                      ),
                    ),
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../../core/network/api_service.dart';
import '../../../../core/network/socket_service.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../chat/presentation/screens/chat_screen.dart';
import '../../../reviews/presentation/widgets/review_dialog.dart';
import '../../data/models/client_order_summary.dart';

class OrderTrackingScreen extends StatefulWidget {
  final ClientOrderSummary order;

  const OrderTrackingScreen({super.key, required this.order});

  @override
  State<OrderTrackingScreen> createState() => _OrderTrackingScreenState();
}

class _OrderTrackingScreenState extends State<OrderTrackingScreen> {
  final SocketService _socket = SocketService.instance;
  final ApiService _api = ApiService();

  late ClientOrderSummary _order;
  StreamSubscription? _statusSub;
  bool _reviewTriggered = false;

  @override
  void initState() {
    super.initState();
    _order = widget.order;
    _socket.joinOrderRoom(_order.id);

    _statusSub = _socket.orderStatusStream.listen((data) async {
      final orderId = data['orderId']?.toString();
      final status = data['status']?.toString();
      if (orderId != _order.id || status == null) return;
      if (!mounted) return;

      // ✅ 1. Mise à jour IMMÉDIATE du statut
      setState(() => _order = _order.copyWith(status: status));

      // ✅ 2. Rechargement COMPLET des infos (livreur, etc.)
      await _refreshOrderFull();

      if (!mounted) return;

      if (status == 'DELIVERED' && !_reviewTriggered) {
        _reviewTriggered = true;
        Future.delayed(const Duration(milliseconds: 800), _openReview);
      }
    });
  }

  Future<void> _refreshOrderFull() async {
    try {
      final response = await _api.dio.get('/orders/${_order.id}');
      final data = response.data['data'] as Map<String, dynamic>?;
      if (data == null || !mounted) return;

      final fresh = ClientOrderSummary.fromJson(data);
      setState(() => _order = fresh);
    } catch (_) {
      // Silencieux : on garde l'ancien ordre
    }
  }

  @override
  void dispose() {
    _statusSub?.cancel();
    _socket.leaveOrderRoom(_order.id);
    super.dispose();
  }

  Future<void> _openReview() async {
    if (!mounted) return;

    final ok = await ReviewDialog.show(
      context,
      orderId: _order.id,
      targetType: 'store',
      targetName: _order.storeName ?? 'Commerce',
      title: 'Notez ${_order.storeName ?? "le commerce"}',
    );
    if (!ok || !mounted) return;

    await Future.delayed(const Duration(milliseconds: 400));

    if (!mounted) return;
    await ReviewDialog.show(
      context,
      orderId: _order.id,
      targetType: 'courier',
      targetName: _order.courierName ?? 'Livreur',
      title: 'Notez le livreur',
    );

    if (!mounted) return;
    Navigator.of(context).pop();
  }

  Future<void> _callPhone(String? phone) async {
    if (phone == null || phone.isEmpty) return;
    final uri = Uri(scheme: 'tel', path: phone);
    if (await canLaunchUrl(uri)) await launchUrl(uri);
  }

  int get _currentStep {
    switch (_order.status) {
      case 'ASSIGNING_DRIVER':
        return 0;
      case 'DRIVER_ACCEPTED':
        return 1;
      case 'ACCEPTED_BY_RESTAURANT':
        return 2;
      case 'ARRIVED_AT_STORE':
        return 3;
      case 'PICKED_UP':
        return 4;
      case 'DELIVERED':
        return 5;
      case 'CANCELLED':
        return -1;
      default:
        return 0;
    }
  }

  ({String title, String subtitle, IconData icon, Color color}) get _status {
    final isDepot = _order.isDepot;
    final storeLabel = _order.storeShortLabel;

    switch (_order.status) {
      case 'ASSIGNING_DRIVER':
        return (
        title: 'Recherche d\'un livreur',
        subtitle: 'Nous cherchons un livreur disponible.',
        icon: Icons.search_rounded,
        color: AppColors.purple,
        );
      case 'DRIVER_ACCEPTED':
        return (
        title: 'Livreur en route',
        subtitle: isDepot
            ? '${_order.courierName ?? "Un livreur"} va chercher votre commande au $storeLabel.'
            : '${_order.courierName ?? "Un livreur"} va chercher votre commande au restaurant.',
        icon: Icons.directions_car_rounded,
        color: AppColors.info,
        );
      case 'ACCEPTED_BY_RESTAURANT':
        return isDepot
            ? (
        title: 'Prêt à récupérer',
        subtitle: 'Votre commande est prête au $storeLabel.',
        icon: Icons.check_circle_outline_rounded,
        color: AppColors.success,
        )
            : (
        title: 'En préparation',
        subtitle:
        'Environ ${_order.etaMinutes} min de préparation.',
        icon: Icons.restaurant_rounded,
        color: AppColors.info,
        );
      case 'ARRIVED_AT_STORE':
        return (
        title: isDepot
            ? 'Livreur au $storeLabel'
            : 'Livreur au restaurant',
        subtitle: 'La commande est en train d\'être récupérée.',
        icon: Icons.storefront_rounded,
        color: AppColors.orangeDark,
        );
      case 'PICKED_UP':
        return (
        title: 'En route vers vous',
        subtitle: 'Arrivée dans ~${_order.etaMinutes} min.',
        icon: Icons.delivery_dining_rounded,
        color: AppColors.orange,
        );
      case 'DELIVERED':
        return (
        title: 'Commande livrée',
        subtitle: 'Bon appétit !',
        icon: Icons.check_circle_rounded,
        color: AppColors.success,
        );
      case 'CANCELLED':
        return (
        title: 'Commande annulée',
        subtitle: 'Cette commande a été annulée.',
        icon: Icons.cancel_rounded,
        color: AppColors.danger,
        );
      default:
        return (
        title: 'Suivi en cours',
        subtitle: '',
        icon: Icons.hourglass_top_rounded,
        color: Colors.grey,
        );
    }
  }

  @override
  Widget build(BuildContext context) {
    final status = _status;
    final isActive = _order.isActive;

    return Scaffold(
      backgroundColor: AppColors.bg,
      appBar: AppBar(
        backgroundColor: AppColors.bg,
        leading: IconButton(
          icon: const Icon(Icons.arrow_back_rounded),
          onPressed: () => Navigator.of(context).pop(),
        ),
        title: const Text(
          'Suivi de commande',
          style: TextStyle(fontWeight: FontWeight.w900),
        ),
      ),
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: _refreshOrderFull,
          color: AppColors.orangeDark,
          child: SingleChildScrollView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Container(
                  padding: const EdgeInsets.all(20),
                  decoration: BoxDecoration(
                    gradient: LinearGradient(
                      colors: [
                        status.color,
                        status.color.withValues(alpha: 0.7),
                      ],
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                    ),
                    borderRadius: BorderRadius.circular(AppRadius.xl),
                    boxShadow: [
                      BoxShadow(
                        color: status.color.withValues(alpha: 0.35),
                        blurRadius: 24,
                        offset: const Offset(0, 10),
                      ),
                    ],
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Container(
                            padding: const EdgeInsets.all(12),
                            decoration: BoxDecoration(
                              color: Colors.white.withValues(alpha: 0.25),
                              borderRadius: BorderRadius.circular(14),
                            ),
                            child: Icon(
                              status.icon,
                              color: Colors.white,
                              size: 28,
                            ),
                          ),
                          const SizedBox(width: 14),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  status.title,
                                  style: const TextStyle(
                                    color: Colors.white,
                                    fontWeight: FontWeight.w900,
                                    fontSize: 17,
                                  ),
                                ),
                                const SizedBox(height: 4),
                                Text(
                                  status.subtitle,
                                  style: TextStyle(
                                    color: Colors.white.withValues(alpha: 0.9),
                                    fontSize: 13,
                                    height: 1.3,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                      if (isActive && _order.etaMinutes > 0) ...[
                        const SizedBox(height: 16),
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 14,
                            vertical: 10,
                          ),
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.2),
                            borderRadius: BorderRadius.circular(12),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              const Icon(
                                Icons.access_time_rounded,
                                color: Colors.white,
                                size: 18,
                              ),
                              const SizedBox(width: 8),
                              Text(
                                'Arrivée estimée : ~${_order.etaMinutes} min',
                                style: const TextStyle(
                                  color: Colors.white,
                                  fontWeight: FontWeight.w800,
                                  fontSize: 13,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
                const SizedBox(height: 20),

                if (_order.status != 'CANCELLED')
                  _TimelineCard(
                    currentStep: _currentStep,
                    isDepot: _order.isDepot,
                    storeLabel: _order.storeShortLabel,
                  ),

                const SizedBox(height: 16),

                // ✅ CARTE LIVREUR (avec bouton chat)
                if (_order.courierName != null && isActive) ...[
                  _CourierCard(
                    order: _order,
                    onCall: () => _callPhone(_order.courierPhone),
                  ),
                  const SizedBox(height: 16),
                ],

                _SummaryCard(order: _order),
                const SizedBox(height: 16),

                _AddressCard(address: _order.deliveryAddress),

                const SizedBox(height: 24),

                if (_order.isDelivered)
                  _DeliveredActions(
                    onReview: _openReview,
                    onBack: () => Navigator.of(context).pop(),
                  )
                else if (_order.isCancelled)
                  SizedBox(
                    width: double.infinity,
                    height: 54,
                    child: OutlinedButton(
                      onPressed: () => Navigator.of(context).pop(),
                      style: OutlinedButton.styleFrom(
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(AppRadius.md),
                        ),
                      ),
                      child: const Text('Retour aux commandes'),
                    ),
                  )
                else
                  const _LiveIndicator(),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

// ---------- Timeline ----------

class _TimelineCard extends StatelessWidget {
  final int currentStep;
  final bool isDepot;
  final String storeLabel;

  const _TimelineCard({
    required this.currentStep,
    required this.isDepot,
    required this.storeLabel,
  });

  List<({IconData icon, String label, String desc})> get _steps {
    if (isDepot) {
      return [
        (
        icon: Icons.assignment_turned_in_rounded,
        label: 'Commande reçue',
        desc: 'Nous cherchons un livreur',
        ),
        (
        icon: Icons.directions_car_rounded,
        label: 'Livreur assigné',
        desc: 'En route vers le $storeLabel',
        ),
        (
        icon: Icons.check_circle_outline_rounded,
        label: 'Prêt à récupérer',
        desc: 'Votre commande est prête au $storeLabel',
        ),
        (
        icon: Icons.storefront_rounded,
        label: 'Récupération',
        desc: 'Le livreur récupère votre commande',
        ),
        (
        icon: Icons.delivery_dining_rounded,
        label: 'En livraison',
        desc: 'Votre livreur est en route',
        ),
        (
        icon: Icons.check_circle_rounded,
        label: 'Livrée',
        desc: 'Bon appétit !',
        ),
      ];
    }

    return [
      (
      icon: Icons.assignment_turned_in_rounded,
      label: 'Commande reçue',
      desc: 'Nous cherchons un livreur',
      ),
      (
      icon: Icons.directions_car_rounded,
      label: 'Livreur assigné',
      desc: 'En route vers le restaurant',
      ),
      (
      icon: Icons.restaurant_rounded,
      label: 'En préparation',
      desc: 'Le restaurant prépare votre commande',
      ),
      (
      icon: Icons.storefront_rounded,
      label: 'Prête',
      desc: 'Le livreur récupère votre commande',
      ),
      (
      icon: Icons.delivery_dining_rounded,
      label: 'En livraison',
      desc: 'Votre livreur est en route',
      ),
      (
      icon: Icons.check_circle_rounded,
      label: 'Livrée',
      desc: 'Bon appétit !',
      ),
    ];
  }

  @override
  Widget build(BuildContext context) {
    final steps = _steps;

    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(AppRadius.lg),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Progression',
            style: TextStyle(
              fontSize: 15,
              fontWeight: FontWeight.w900,
            ),
          ),
          const SizedBox(height: 16),
          ...List.generate(steps.length, (i) {
            final step = steps[i];
            final isDone = i <= currentStep;
            final isActive = i == currentStep;
            final isLast = i == steps.length - 1;

            return IntrinsicHeight(
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Column(
                    children: [
                      Container(
                        width: 30,
                        height: 30,
                        decoration: BoxDecoration(
                          gradient:
                          isDone ? AppColors.brandGradient : null,
                          color: isDone ? null : AppColors.surface,
                          shape: BoxShape.circle,
                          boxShadow: isActive
                              ? [
                            BoxShadow(
                              color: AppColors.yellow
                                  .withValues(alpha: 0.5),
                              blurRadius: 12,
                              offset: const Offset(0, 4),
                            ),
                          ]
                              : null,
                        ),
                        child: Icon(
                          step.icon,
                          color:
                          isDone ? Colors.black : AppColors.textTertiary,
                          size: 15,
                        ),
                      ),
                      if (!isLast)
                        Expanded(
                          child: Container(
                            width: 2,
                            color: isDone && i < currentStep
                                ? AppColors.orangeDark
                                : Colors.grey.shade200,
                          ),
                        ),
                    ],
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Padding(
                      padding: EdgeInsets.only(bottom: isLast ? 0 : 16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            step.label,
                            style: TextStyle(
                              fontWeight: isActive
                                  ? FontWeight.w900
                                  : FontWeight.w700,
                              fontSize: 14,
                              color: isDone
                                  ? AppColors.textPrimary
                                  : AppColors.textTertiary,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            step.desc,
                            style: TextStyle(
                              fontSize: 12,
                              color: isDone
                                  ? AppColors.textSecondary
                                  : AppColors.textTertiary,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            );
          }),
        ],
      ),
    );
  }
}

// ---------- Courier Card ----------

class _CourierCard extends StatelessWidget {
  final ClientOrderSummary order;
  final VoidCallback onCall;

  const _CourierCard({
    required this.order,
    required this.onCall,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(AppRadius.lg),
      ),
      child: Row(
        children: [
          Container(
            width: 48,
            height: 48,
            decoration: BoxDecoration(
              gradient: AppColors.brandGradient,
              shape: BoxShape.circle,
            ),
            child: const Icon(
              Icons.delivery_dining_rounded,
              color: Colors.black,
              size: 26,
            ),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Votre livreur',
                  style: TextStyle(
                    fontSize: 11,
                    color: AppColors.textTertiary,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  order.courierName ?? 'Livreur',
                  style: const TextStyle(
                    fontWeight: FontWeight.w900,
                    fontSize: 15,
                  ),
                ),
              ],
            ),
          ),
          if (order.courierPhone != null &&
              order.courierPhone!.isNotEmpty)
            Material(
              color: AppColors.black,
              shape: const CircleBorder(),
              child: InkWell(
                onTap: onCall,
                customBorder: const CircleBorder(),
                child: const Padding(
                  padding: EdgeInsets.all(10),
                  child: Icon(
                    Icons.phone_rounded,
                    color: AppColors.yellow,
                    size: 20,
                  ),
                ),
              ),
            ),
          const SizedBox(width: 8),
          Material(
            color: AppColors.yellow,
            shape: const CircleBorder(),
            child: InkWell(
              onTap: () {
                Navigator.of(context).push(
                  MaterialPageRoute(
                    builder: (_) => ChatScreen(
                      orderId: order.id,
                      otherName: order.courierName ?? 'Livreur',
                      otherRole: 'courier',
                      otherPhone: order.courierPhone,
                    ),
                  ),
                );
              },
              customBorder: const CircleBorder(),
              child: const Padding(
                padding: EdgeInsets.all(10),
                child: Icon(
                  Icons.chat_bubble_rounded,
                  color: Colors.black,
                  size: 20,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

// ---------- Summary Card ----------

class _SummaryCard extends StatelessWidget {
  final ClientOrderSummary order;

  const _SummaryCard({required this.order});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(AppRadius.lg),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Icon(
                Icons.receipt_long_rounded,
                size: 18,
                color: AppColors.orangeDark,
              ),
              const SizedBox(width: 8),
              const Text(
                'Récapitulatif',
                style: TextStyle(
                  fontSize: 15,
                  fontWeight: FontWeight.w900,
                ),
              ),
              const Spacer(),
              Text(
                order.reference,
                style: const TextStyle(
                  fontSize: 11,
                  color: AppColors.textTertiary,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Container(
            padding: const EdgeInsets.symmetric(
              horizontal: 8,
              vertical: 3,
            ),
            decoration: BoxDecoration(
              color: AppColors.yellow.withValues(alpha: 0.2),
              borderRadius: BorderRadius.circular(6),
            ),
            child: Text(
              order.storeTypeLabel.toUpperCase(),
              style: const TextStyle(
                fontSize: 10,
                fontWeight: FontWeight.w900,
                color: AppColors.orangeDark,
                letterSpacing: 0.3,
              ),
            ),
          ),
          const SizedBox(height: 12),
          ...order.items.map((it) {
            return Padding(
              padding: const EdgeInsets.symmetric(vertical: 4),
              child: Row(
                children: [
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 8,
                      vertical: 3,
                    ),
                    decoration: BoxDecoration(
                      color: AppColors.yellow.withValues(alpha: 0.3),
                      borderRadius: BorderRadius.circular(6),
                    ),
                    child: Text(
                      'x${it.quantity}',
                      style: const TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w900,
                        color: Colors.black,
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      it.name,
                      style: const TextStyle(
                        fontSize: 13.5,
                        fontWeight: FontWeight.w600,
                      ),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                  ),
                  Text(
                    '${it.totalPrice.toStringAsFixed(2)} DT',
                    style: const TextStyle(
                      fontWeight: FontWeight.w800,
                      fontSize: 13.5,
                    ),
                  ),
                ],
              ),
            );
          }),
          const Divider(height: 24),
          _row('Sous-total', order.subtotal),
          const SizedBox(height: 4),
          _row('Livraison', order.deliveryFee),
          const Divider(height: 24),
          Row(
            children: [
              const Text(
                'Total',
                style: TextStyle(
                  fontWeight: FontWeight.w900,
                  fontSize: 15,
                ),
              ),
              const Spacer(),
              Text(
                '${order.total.toStringAsFixed(2)} DT',
                style: const TextStyle(
                  fontWeight: FontWeight.w900,
                  fontSize: 18,
                  color: AppColors.orangeDark,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _row(String label, double value) {
    return Row(
      children: [
        Text(
          label,
          style: const TextStyle(
            fontSize: 13,
            color: AppColors.textSecondary,
            fontWeight: FontWeight.w600,
          ),
        ),
        const Spacer(),
        Text(
          '${value.toStringAsFixed(2)} DT',
          style: const TextStyle(
            fontSize: 13,
            fontWeight: FontWeight.w700,
          ),
        ),
      ],
    );
  }
}

// ---------- Address Card ----------

class _AddressCard extends StatelessWidget {
  final String address;

  const _AddressCard({required this.address});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(AppRadius.lg),
      ),
      child: Row(
        children: [
          Container(
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: AppColors.danger.withValues(alpha: 0.1),
              borderRadius: BorderRadius.circular(12),
            ),
            child: const Icon(
              Icons.location_on_rounded,
              color: AppColors.danger,
              size: 20,
            ),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Livraison à',
                  style: TextStyle(
                    fontSize: 11,
                    color: AppColors.textTertiary,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  address,
                  style: const TextStyle(
                    fontWeight: FontWeight.w800,
                    fontSize: 14,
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

// ---------- Live Indicator ----------

class _LiveIndicator extends StatelessWidget {
  const _LiveIndicator();

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.info.withValues(alpha: 0.08),
        borderRadius: BorderRadius.circular(AppRadius.md),
      ),
      child: Row(
        children: [
          Container(
            width: 8,
            height: 8,
            decoration: const BoxDecoration(
              color: AppColors.info,
              shape: BoxShape.circle,
            ),
          ),
          const SizedBox(width: 10),
          const Expanded(
            child: Text(
              'Cette page se met à jour automatiquement.',
              style: TextStyle(
                color: AppColors.info,
                fontSize: 12.5,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

// ---------- Delivered Actions ----------

class _DeliveredActions extends StatelessWidget {
  final VoidCallback onReview;
  final VoidCallback onBack;

  const _DeliveredActions({
    required this.onReview,
    required this.onBack,
  });

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        AppGradientButton(
          label: 'Laisser un avis',
          icon: Icons.star_rounded,
          onPressed: onReview,
        ),
        const SizedBox(height: 10),
        SizedBox(
          width: double.infinity,
          height: 50,
          child: OutlinedButton(
            onPressed: onBack,
            style: OutlinedButton.styleFrom(
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(AppRadius.md),
              ),
            ),
            child: const Text('Retour aux commandes'),
          ),
        ),
      ],
    );
  }
}
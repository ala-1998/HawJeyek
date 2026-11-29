import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../../../../core/network/socket_service.dart';
import '../../../../../core/theme/app_theme.dart';
import '../../../../on_demand_delivery/data/models/delivery_offer_model.dart';
import '../../../../on_demand_delivery/data/models/on_demand_delivery_model.dart';
import '../../../../on_demand_delivery/presentation/widgets/delivery_status_timeline.dart';
import '../../../presentation/providers/courier_provider.dart';
import '../../../presentation/widgets/delivery_acceptance_banner.dart';
import '../../data/repositories/courier_on_demand_repository.dart';

class CourierOnDemandDetailScreen extends StatefulWidget {
  final OnDemandDeliveryModel delivery;
  final DeliveryOfferModel? submittedOffer;

  const CourierOnDemandDetailScreen({
    super.key,
    required this.delivery,
    this.submittedOffer,
  });

  @override
  State<CourierOnDemandDetailScreen> createState() =>
      _CourierOnDemandDetailScreenState();
}

class _CourierOnDemandDetailScreenState
    extends State<CourierOnDemandDetailScreen> {
  final _repository = CourierOnDemandRepository();
  final _socket = SocketService.instance;
  late OnDemandDeliveryModel _delivery;
  bool _isLoading = true;
  bool _isBusy = false;
  String? _error;
  StreamSubscription<Map<String, dynamic>>? _statusSubscription;
  StreamSubscription<Map<String, dynamic>>? _cancelledSubscription;

  @override
  void initState() {
    super.initState();
    _delivery = widget.delivery;
    _statusSubscription = _socket.onDemandStatusChangedStream.listen((data) {
      _refreshForEvent(data);
      if (data['status'] == 'delivered') _refreshCourierStats();
    });
    _cancelledSubscription = _socket.onDemandCancelledStream.listen((data) {
      _refreshForEvent(data);
      _refreshCourierStats();
    });
    _refresh();
  }

  @override
  void dispose() {
    _statusSubscription?.cancel();
    _cancelledSubscription?.cancel();
    super.dispose();
  }

  void _refreshForEvent(Map<String, dynamic> data) {
    if ((data['deliveryId'] ?? '').toString() != _delivery.id) return;
    _refresh();
  }

  void _refreshCourierStats() {
    if (!mounted) return;
    unawaited(context.read<CourierProvider>().refresh());
  }

  Future<void> _refresh() async {
    try {
      final delivery = await _repository.fetchDeliveryById(_delivery.id);
      if (!mounted) return;
      setState(() {
        _delivery = delivery;
        _isLoading = false;
        _error = null;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _isLoading = false;
        _error = error.toString().replaceFirst('Exception: ', '');
      });
    }
  }

  Future<void> _advanceStatus() async {
    if (_isBusy) return;
    final nextStatus = switch (_delivery.status) {
      'accepted' => 'picked_up',
      'picked_up' => 'in_transit',
      'in_transit' => 'delivered',
      _ => null,
    };
    if (nextStatus == null) return;

    String? confirmationCode;
    if (nextStatus == 'delivered') {
      confirmationCode = await _askForConfirmationCode();
      if (confirmationCode == null || !mounted) return;
    }

    setState(() => _isBusy = true);
    try {
      final updated = await _repository.updateStatus(
        deliveryId: _delivery.id,
        status: nextStatus,
        confirmationCode: confirmationCode,
      );
      if (!mounted) return;
      setState(() => _delivery = updated);
      if (nextStatus == 'delivered') {
        await context.read<CourierProvider>().refresh();
      }
      if (!mounted) return;
      _showMessage(_statusSuccessMessage(nextStatus));
    } catch (error) {
      if (!mounted) return;
      _showMessage(
        error.toString().replaceFirst('Exception: ', ''),
        color: AppColors.danger,
      );
      await _refresh();
    } finally {
      if (mounted) setState(() => _isBusy = false);
    }
  }

  Future<String?> _askForConfirmationCode() async {
    final controller = TextEditingController();
    final result = await showDialog<String>(
      context: context,
      builder: (context) => AlertDialog(
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppRadius.lg),
        ),
        title: const Text(
          'Code de confirmation',
          style: TextStyle(fontWeight: FontWeight.w900),
        ),
        content: TextField(
          controller: controller,
          autofocus: true,
          keyboardType: TextInputType.number,
          inputFormatters: [FilteringTextInputFormatter.digitsOnly],
          maxLength: 4,
          textAlign: TextAlign.center,
          style: const TextStyle(
            fontSize: 26,
            letterSpacing: 8,
            fontWeight: FontWeight.w900,
          ),
          decoration: const InputDecoration(hintText: '••••', counterText: ''),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Retour'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: AppColors.yellow,
              foregroundColor: AppColors.black,
            ),
            onPressed: () {
              final code = controller.text.trim();
              if (!RegExp(r'^\d{4}$').hasMatch(code)) {
                _showMessage('Le code doit contenir 4 chiffres.');
                return;
              }
              Navigator.pop(context, code);
            },
            child: const Text('Confirmer'),
          ),
        ],
      ),
    );
    controller.dispose();
    return result;
  }

  Future<void> _cancelMission() async {
    final reasonController = TextEditingController();
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppRadius.lg),
        ),
        title: const Text(
          'Annuler cette mission ?',
          style: TextStyle(fontWeight: FontWeight.w900),
        ),
        content: TextField(
          controller: reasonController,
          maxLength: 500,
          decoration: const InputDecoration(hintText: 'Motif (facultatif)'),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Retour'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: AppColors.danger,
              foregroundColor: Colors.white,
            ),
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Annuler la mission'),
          ),
        ],
      ),
    );
    final reason = reasonController.text.trim();
    reasonController.dispose();
    if (confirmed != true) return;

    setState(() => _isBusy = true);
    try {
      final updated = await _repository.cancel(
        deliveryId: _delivery.id,
        reason: reason,
      );
      if (!mounted) return;
      setState(() => _delivery = updated);
      await context.read<CourierProvider>().refresh();
      if (!mounted) return;
      _showMessage('Mission annulée.');
    } catch (error) {
      if (!mounted) return;
      _showMessage(
        error.toString().replaceFirst('Exception: ', ''),
        color: AppColors.danger,
      );
    } finally {
      if (mounted) setState(() => _isBusy = false);
    }
  }

  String _statusSuccessMessage(String status) {
    switch (status) {
      case 'picked_up':
        return 'Colis récupéré. Le client a été informé.';
      case 'in_transit':
        return 'Livraison démarrée. Le client a été informé.';
      default:
        return 'Livraison confirmée. Merci !';
    }
  }

  void _showMessage(String message, {Color color = AppColors.black}) {
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(message), backgroundColor: color));
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.bg,
      appBar: AppBar(
        backgroundColor: AppColors.black,
        foregroundColor: Colors.white,
        title: const Text(
          'Mission à la demande',
          style: TextStyle(fontWeight: FontWeight.w900),
        ),
        actions: [
          IconButton(
            onPressed: _refresh,
            tooltip: 'Actualiser',
            icon: const Icon(Icons.refresh_rounded),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _refresh,
        color: AppColors.orangeDark,
        child: _isLoading && _error == null
            ? ListView(
                physics: const AlwaysScrollableScrollPhysics(),
                children: const [
                  SizedBox(
                    height: 420,
                    child: Center(
                      child: CircularProgressIndicator(
                        color: AppColors.orangeDark,
                      ),
                    ),
                  ),
                ],
              )
            : ListView(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: const EdgeInsets.all(AppSpacing.lg),
                children: [
                  if (_error != null) _errorMessage(),
                  _headerCard(),
                  if (_delivery.status == 'offer_received') ...[
                    const SizedBox(height: AppSpacing.md),
                    DeliveryAcceptanceBanner(
                      title: 'En attente d’acceptation client',
                      description: 'Votre proposition a été envoyée au client.',
                      proposedPrice:
                          widget.submittedOffer?.amount ?? _delivery.finalPrice,
                    ),
                  ],
                  const SizedBox(height: AppSpacing.md),
                  _routeCard(),
                  const SizedBox(height: AppSpacing.md),
                  _timelineCard(),
                  if (_delivery.finalPrice != null ||
                      (_delivery.status == 'offer_received' &&
                          widget.submittedOffer != null)) ...[
                    const SizedBox(height: AppSpacing.md),
                    _priceCard(
                      amount:
                          _delivery.finalPrice ?? widget.submittedOffer!.amount,
                      label: _delivery.finalPrice == null
                          ? 'Prix proposé'
                          : 'Prix convenu',
                    ),
                  ],
                  if (_delivery.status == 'accepted') ...[
                    const SizedBox(height: AppSpacing.lg),
                    OutlinedButton.icon(
                      onPressed: _isBusy ? null : _cancelMission,
                      icon: const Icon(Icons.close_rounded),
                      label: const Text('Annuler la mission'),
                      style: OutlinedButton.styleFrom(
                        foregroundColor: AppColors.danger,
                        side: const BorderSide(color: AppColors.danger),
                        minimumSize: const Size.fromHeight(50),
                      ),
                    ),
                  ],
                  if (_nextActionLabel != null) ...[
                    const SizedBox(height: AppSpacing.md),
                    FilledButton.icon(
                      onPressed: _isBusy ? null : _advanceStatus,
                      icon: _isBusy
                          ? const SizedBox(
                              height: 18,
                              width: 18,
                              child: CircularProgressIndicator(
                                strokeWidth: 2,
                                color: AppColors.black,
                              ),
                            )
                          : Icon(_nextActionIcon),
                      label: Text(
                        _isBusy ? 'Mise à jour...' : _nextActionLabel!,
                      ),
                      style: FilledButton.styleFrom(
                        backgroundColor: AppColors.yellow,
                        foregroundColor: AppColors.black,
                        minimumSize: const Size.fromHeight(54),
                      ),
                    ),
                  ],
                ],
              ),
      ),
    );
  }

  String? get _nextActionLabel {
    switch (_delivery.status) {
      case 'accepted':
        return 'J’ai récupéré le colis';
      case 'picked_up':
        return 'Démarrer la livraison';
      case 'in_transit':
        return 'Confirmer la livraison';
      default:
        return null;
    }
  }

  IconData get _nextActionIcon {
    switch (_delivery.status) {
      case 'accepted':
        return Icons.inventory_2_rounded;
      case 'picked_up':
        return Icons.directions_bike_rounded;
      default:
        return Icons.verified_rounded;
    }
  }

  Widget _errorMessage() {
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.md),
      child: Container(
        padding: const EdgeInsets.all(AppSpacing.md),
        decoration: BoxDecoration(
          color: AppColors.danger.withValues(alpha: 0.08),
          borderRadius: BorderRadius.circular(AppRadius.md),
        ),
        child: Row(
          children: [
            const Icon(Icons.error_outline_rounded, color: AppColors.danger),
            const SizedBox(width: AppSpacing.sm),
            Expanded(
              child: Text(
                _error!,
                style: const TextStyle(
                  color: AppColors.danger,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
            IconButton(onPressed: _refresh, icon: const Icon(Icons.refresh)),
          ],
        ),
      ),
    );
  }

  Widget _headerCard() {
    return _card(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            _delivery.reference,
            style: const TextStyle(
              color: AppColors.textSecondary,
              fontSize: 11,
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: AppSpacing.sm),
          Text(
            _delivery.description,
            style: const TextStyle(
              color: AppColors.textPrimary,
              fontSize: 17,
              fontWeight: FontWeight.w900,
              height: 1.35,
            ),
          ),
          const SizedBox(height: AppSpacing.md),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
            decoration: BoxDecoration(
              color: _delivery.statusColor.withValues(alpha: 0.12),
              borderRadius: BorderRadius.circular(AppRadius.pill),
            ),
            child: Text(
              _delivery.statusLabel,
              style: TextStyle(
                color: _delivery.statusColor,
                fontSize: 11,
                fontWeight: FontWeight.w900,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _routeCard() {
    return _card(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Informations de livraison',
            style: TextStyle(
              color: AppColors.textPrimary,
              fontSize: 15,
              fontWeight: FontWeight.w900,
            ),
          ),
          const SizedBox(height: AppSpacing.md),
          _address(
            Icons.trip_origin_rounded,
            AppColors.orangeDark,
            'Pickup',
            _delivery.pickupAddress.address,
          ),
          const Padding(
            padding: EdgeInsets.only(left: 9, top: 3, bottom: 3),
            child: SizedBox(
              height: 14,
              child: VerticalDivider(
                width: 1,
                thickness: 1,
                color: AppColors.textTertiary,
              ),
            ),
          ),
          _address(
            Icons.location_on_rounded,
            AppColors.success,
            'Destination',
            _delivery.dropoffAddress.address,
          ),
          if (_delivery.notes != null && _delivery.notes!.isNotEmpty) ...[
            const SizedBox(height: AppSpacing.md),
            Container(
              padding: const EdgeInsets.all(AppSpacing.md),
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(AppRadius.md),
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Icon(
                    Icons.notes_rounded,
                    color: AppColors.textSecondary,
                    size: 18,
                  ),
                  const SizedBox(width: AppSpacing.sm),
                  Expanded(
                    child: Text(
                      _delivery.notes!,
                      style: const TextStyle(
                        color: AppColors.textSecondary,
                        height: 1.4,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
          if (_delivery.courierDistanceKm != null ||
              _delivery.distanceKm != null) ...[
            const SizedBox(height: AppSpacing.md),
            Wrap(
              spacing: AppSpacing.sm,
              children: [
                if (_delivery.courierDistanceKm != null)
                  _infoChip(
                    'Pickup à ${_delivery.courierDistanceKm!.toStringAsFixed(1)} km',
                  ),
                if (_delivery.distanceKm != null)
                  _infoChip(
                    'Parcours ${_delivery.distanceKm!.toStringAsFixed(1)} km',
                  ),
              ],
            ),
          ],
        ],
      ),
    );
  }

  Widget _timelineCard() {
    return _card(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Progression',
            style: TextStyle(
              color: AppColors.textPrimary,
              fontSize: 15,
              fontWeight: FontWeight.w900,
            ),
          ),
          const SizedBox(height: AppSpacing.lg),
          DeliveryStatusTimeline(
            currentStatus: _delivery.status,
            statusHistory: _delivery.statusHistory,
          ),
        ],
      ),
    );
  }

  Widget _priceCard({required double amount, required String label}) {
    return Container(
      padding: const EdgeInsets.all(AppSpacing.lg),
      decoration: BoxDecoration(
        gradient: AppColors.brandGradient,
        borderRadius: BorderRadius.circular(AppRadius.lg),
        boxShadow: AppShadow.yellowGlow,
      ),
      child: Row(
        children: [
          const Icon(Icons.payments_rounded, color: AppColors.black, size: 28),
          const SizedBox(width: AppSpacing.md),
          Expanded(
            child: Text(
              label,
              style: TextStyle(
                color: AppColors.black,
                fontWeight: FontWeight.w800,
              ),
            ),
          ),
          Text(
            '${amount.toStringAsFixed(2)} DT',
            style: const TextStyle(
              color: AppColors.black,
              fontSize: 20,
              fontWeight: FontWeight.w900,
            ),
          ),
        ],
      ),
    );
  }

  Widget _address(IconData icon, Color color, String label, String address) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(icon, size: 19, color: color),
        const SizedBox(width: AppSpacing.md),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                label,
                style: const TextStyle(
                  color: AppColors.textSecondary,
                  fontSize: 11,
                  fontWeight: FontWeight.w700,
                ),
              ),
              const SizedBox(height: 2),
              Text(
                address,
                style: const TextStyle(
                  color: AppColors.textPrimary,
                  fontSize: 13,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _infoChip(String label) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppRadius.pill),
      ),
      child: Text(
        label,
        style: const TextStyle(
          color: AppColors.textSecondary,
          fontSize: 11,
          fontWeight: FontWeight.w700,
        ),
      ),
    );
  }

  Widget _card({required Widget child}) {
    return Container(
      padding: const EdgeInsets.all(AppSpacing.lg),
      decoration: BoxDecoration(
        color: AppColors.card,
        borderRadius: BorderRadius.circular(AppRadius.lg),
        boxShadow: AppShadow.soft,
      ),
      child: child,
    );
  }
}

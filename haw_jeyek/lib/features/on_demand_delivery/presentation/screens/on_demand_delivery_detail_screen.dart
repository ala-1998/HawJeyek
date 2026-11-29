import 'dart:async';

import 'package:flutter/material.dart';

import '../../../../core/network/socket_service.dart';
import '../../../../core/theme/app_theme.dart';
import '../../data/models/delivery_offer_model.dart';
import '../../data/models/on_demand_delivery_model.dart';
import '../../data/repositories/on_demand_delivery_repository.dart';
import '../widgets/delivery_status_timeline.dart';
import '../widgets/offer_card.dart';

class OnDemandDeliveryDetailScreen extends StatefulWidget {
  final OnDemandDeliveryModel delivery;

  const OnDemandDeliveryDetailScreen({super.key, required this.delivery});

  @override
  State<OnDemandDeliveryDetailScreen> createState() =>
      _OnDemandDeliveryDetailScreenState();
}

class _OnDemandDeliveryDetailScreenState
    extends State<OnDemandDeliveryDetailScreen> {
  final _repository = OnDemandDeliveryRepository();
  late OnDemandDeliveryModel _delivery;
  List<DeliveryOfferModel> _offers = const [];
  bool _isLoading = true;
  bool _isCancelling = false;
  String? _error;
  StreamSubscription<Map<String, dynamic>>? _offerReceivedSubscription;
  StreamSubscription<Map<String, dynamic>>? _statusChangedSubscription;
  StreamSubscription<Map<String, dynamic>>? _cancelledSubscription;

  @override
  void initState() {
    super.initState();
    _delivery = widget.delivery;
    final socket = SocketService.instance;
    _offerReceivedSubscription = socket.onDemandOfferReceivedStream.listen((
      data,
    ) {
      _handleRealtime(data, 'Un livreur vient de proposer un prix.');
    });
    _statusChangedSubscription = socket.onDemandStatusChangedStream.listen((
      data,
    ) {
      _handleRealtime(data, 'Le statut de votre livraison a changé.');
    });
    _cancelledSubscription = socket.onDemandCancelledStream.listen((data) {
      _handleRealtime(data, 'La livraison a été annulée.');
    });
    _refresh();
  }

  @override
  void dispose() {
    _offerReceivedSubscription?.cancel();
    _statusChangedSubscription?.cancel();
    _cancelledSubscription?.cancel();
    super.dispose();
  }

  void _handleRealtime(Map<String, dynamic> data, String message) {
    if ((data['deliveryId'] ?? '').toString() != _delivery.id) return;
    if (mounted) {
      ScaffoldMessenger.of(context)
        ..hideCurrentSnackBar()
        ..showSnackBar(
          SnackBar(content: Text(message), backgroundColor: AppColors.black),
        );
    }
    _refresh();
  }

  Future<void> _refresh({bool showLoading = false}) async {
    if (showLoading && mounted) {
      setState(() {
        _isLoading = true;
        _error = null;
      });
    }
    try {
      final delivery = await _repository.fetchDeliveryById(_delivery.id);
      final offers = delivery.isPending
          ? await _repository.fetchOffersForDelivery(delivery.id)
          : <DeliveryOfferModel>[];
      if (!mounted) return;
      setState(() {
        _delivery = delivery;
        _offers = offers;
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

  Future<void> _acceptOffer(DeliveryOfferModel offer) async {
    try {
      final delivery = await _repository.acceptOffer(_delivery.id, offer.id);
      if (!mounted) return;
      setState(() => _delivery = delivery);
      await _refresh();
      if (!mounted) return;
      _showMessage('Offre acceptée. Le livreur a été informé.');
    } catch (error) {
      if (!mounted) return;
      _showMessage(
        error.toString().replaceFirst('Exception: ', ''),
        color: AppColors.danger,
      );
      await _refresh();
    }
  }

  Future<void> _rejectOffer(DeliveryOfferModel offer) async {
    try {
      await _repository.rejectOffer(_delivery.id, offer.id);
      await _refresh();
      if (!mounted) return;
      _showMessage('Offre refusée.');
    } catch (error) {
      if (!mounted) return;
      _showMessage(
        error.toString().replaceFirst('Exception: ', ''),
        color: AppColors.danger,
      );
    }
  }

  Future<void> _cancelDelivery() async {
    final reasonController = TextEditingController();
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppRadius.lg),
        ),
        title: const Text(
          'Annuler la demande ?',
          style: TextStyle(fontWeight: FontWeight.w900),
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text(
              'Cette action annulera la demande de livraison.',
              style: TextStyle(height: 1.4),
            ),
            const SizedBox(height: AppSpacing.md),
            TextField(
              controller: reasonController,
              maxLength: 500,
              decoration: const InputDecoration(hintText: 'Motif (facultatif)'),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Continuer la demande'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: AppColors.danger,
              foregroundColor: Colors.white,
            ),
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Annuler la livraison'),
          ),
        ],
      ),
    );
    final reason = reasonController.text.trim();
    reasonController.dispose();
    if (confirmed != true) return;

    setState(() => _isCancelling = true);
    try {
      final updated = await _repository.cancelDelivery(
        _delivery.id,
        reason: reason,
      );
      if (!mounted) return;
      setState(() => _delivery = updated);
      await _refresh();
      if (mounted) _showMessage('Demande annulée.');
    } catch (error) {
      if (!mounted) return;
      _showMessage(
        error.toString().replaceFirst('Exception: ', ''),
        color: AppColors.danger,
      );
    } finally {
      if (mounted) setState(() => _isCancelling = false);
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
          'Détails de livraison',
          style: TextStyle(fontWeight: FontWeight.w900),
        ),
        actions: [
          IconButton(
            onPressed: () => _refresh(showLoading: true),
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
                  if (_error != null) ...[
                    _errorCard(),
                    const SizedBox(height: AppSpacing.md),
                  ],
                  _headerCard(),
                  const SizedBox(height: AppSpacing.md),
                  _detailsCard(),
                  const SizedBox(height: AppSpacing.md),
                  _timelineCard(),
                  if (_delivery.status == 'accepted') ...[
                    const SizedBox(height: AppSpacing.md),
                    _acceptedCard(),
                  ],
                  if (_delivery.isPending) ...[
                    const SizedBox(height: AppSpacing.md),
                    _offersSection(),
                  ],
                  if (_delivery.canCancel) ...[
                    const SizedBox(height: AppSpacing.lg),
                    OutlinedButton.icon(
                      onPressed: _isCancelling ? null : _cancelDelivery,
                      icon: _isCancelling
                          ? const SizedBox(
                              height: 16,
                              width: 16,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : const Icon(Icons.close_rounded),
                      label: const Text('Annuler la demande'),
                      style: OutlinedButton.styleFrom(
                        foregroundColor: AppColors.danger,
                        side: const BorderSide(color: AppColors.danger),
                        minimumSize: const Size.fromHeight(50),
                      ),
                    ),
                  ],
                ],
              ),
      ),
    );
  }

  Widget _errorCard() {
    return Container(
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
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
          IconButton(
            onPressed: () => _refresh(showLoading: true),
            icon: const Icon(Icons.refresh_rounded),
          ),
        ],
      ),
    );
  }

  Widget _headerCard() {
    return _card(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  _delivery.reference,
                  style: const TextStyle(
                    color: AppColors.textSecondary,
                    fontSize: 12,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: AppSpacing.xs),
                Text(
                  _delivery.description,
                  style: const TextStyle(
                    color: AppColors.textPrimary,
                    fontSize: 17,
                    fontWeight: FontWeight.w900,
                    height: 1.3,
                  ),
                ),
                const SizedBox(height: AppSpacing.sm),
                Text(
                  _formatDate(_delivery.createdAt),
                  style: const TextStyle(
                    color: AppColors.textTertiary,
                    fontSize: 11,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: AppSpacing.sm),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
            decoration: BoxDecoration(
              color: _delivery.statusColor.withValues(alpha: 0.12),
              borderRadius: BorderRadius.circular(AppRadius.pill),
            ),
            child: Text(
              _delivery.statusLabel,
              style: TextStyle(
                color: _delivery.statusColor,
                fontSize: 10,
                fontWeight: FontWeight.w900,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _detailsCard() {
    return _card(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Parcours',
            style: TextStyle(
              color: AppColors.textPrimary,
              fontSize: 15,
              fontWeight: FontWeight.w900,
            ),
          ),
          const SizedBox(height: AppSpacing.md),
          _addressRow(
            icon: Icons.trip_origin_rounded,
            color: AppColors.orangeDark,
            title: 'Récupération',
            address: _delivery.pickupAddress.address,
          ),
          const Padding(
            padding: EdgeInsets.only(left: 10, top: 4, bottom: 4),
            child: SizedBox(
              height: 18,
              child: VerticalDivider(
                width: 1,
                thickness: 1,
                color: AppColors.textTertiary,
              ),
            ),
          ),
          _addressRow(
            icon: Icons.location_on_rounded,
            color: AppColors.success,
            title: 'Destination',
            address: _delivery.dropoffAddress.address,
          ),
          if (_delivery.notes != null && _delivery.notes!.isNotEmpty) ...[
            const SizedBox(height: AppSpacing.md),
            const Divider(height: 1),
            const SizedBox(height: AppSpacing.md),
            const Text(
              'Notes',
              style: TextStyle(
                color: AppColors.textSecondary,
                fontSize: 12,
                fontWeight: FontWeight.w800,
              ),
            ),
            const SizedBox(height: AppSpacing.xs),
            Text(
              _delivery.notes!,
              style: const TextStyle(color: AppColors.textPrimary, height: 1.4),
            ),
          ],
          if (_delivery.size != null ||
              _delivery.distanceKm != null ||
              _delivery.etaMinutes != null) ...[
            const SizedBox(height: AppSpacing.md),
            Wrap(
              spacing: AppSpacing.md,
              runSpacing: AppSpacing.sm,
              children: [
                if (_delivery.size != null)
                  _infoChip('Taille : ${_sizeLabel(_delivery.size!)}'),
                if (_delivery.distanceKm != null)
                  _infoChip('${_delivery.distanceKm!.toStringAsFixed(1)} km'),
                if (_delivery.etaMinutes != null)
                  _infoChip('${_delivery.etaMinutes} min estimées'),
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
            'Suivi de la livraison',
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

  Widget _acceptedCard() {
    return Container(
      padding: const EdgeInsets.all(AppSpacing.lg),
      decoration: BoxDecoration(
        gradient: AppColors.brandGradient,
        borderRadius: BorderRadius.circular(AppRadius.lg),
        boxShadow: AppShadow.yellowGlow,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Votre livreur',
            style: TextStyle(
              color: AppColors.black,
              fontSize: 13,
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: AppSpacing.xs),
          Text(
            _delivery.courierName ?? 'Livreur assigné',
            style: const TextStyle(
              color: AppColors.black,
              fontSize: 18,
              fontWeight: FontWeight.w900,
            ),
          ),
          const SizedBox(height: AppSpacing.md),
          Text(
            '${(_delivery.finalPrice ?? 0).toStringAsFixed(2)} DT',
            style: const TextStyle(
              color: AppColors.black,
              fontSize: 21,
              fontWeight: FontWeight.w900,
            ),
          ),
          const SizedBox(height: AppSpacing.lg),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.symmetric(
              horizontal: AppSpacing.md,
              vertical: AppSpacing.lg,
            ),
            decoration: BoxDecoration(
              color: AppColors.black,
              borderRadius: BorderRadius.circular(AppRadius.md),
            ),
            child: Column(
              children: [
                const Text(
                  'CODE DE CONFIRMATION',
                  style: TextStyle(
                    color: AppColors.yellow,
                    fontSize: 11,
                    letterSpacing: 1.4,
                    fontWeight: FontWeight.w900,
                  ),
                ),
                const SizedBox(height: AppSpacing.xs),
                Text(
                  _delivery.confirmationCode ?? '----',
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 38,
                    letterSpacing: 10,
                    fontWeight: FontWeight.w900,
                  ),
                ),
                const SizedBox(height: AppSpacing.xs),
                const Text(
                  'Communiquez ce code au livreur à la réception.',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    color: Colors.white70,
                    fontSize: 11,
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

  Widget _offersSection() {
    return _card(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Expanded(
                child: Text(
                  'Offres des livreurs',
                  style: TextStyle(
                    color: AppColors.textPrimary,
                    fontSize: 15,
                    fontWeight: FontWeight.w900,
                  ),
                ),
              ),
              if (_isLoading)
                const SizedBox(
                  height: 18,
                  width: 18,
                  child: CircularProgressIndicator(strokeWidth: 2),
                ),
            ],
          ),
          const SizedBox(height: AppSpacing.md),
          if (_offers.isEmpty)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: AppSpacing.md),
              child: Text(
                'Aucune offre reçue pour le moment.',
                style: TextStyle(
                  color: AppColors.textSecondary,
                  fontWeight: FontWeight.w600,
                ),
              ),
            )
          else
            for (var index = 0; index < _offers.length; index++) ...[
              if (index > 0) const SizedBox(height: AppSpacing.md),
              OfferCard(
                offer: _offers[index],
                onAccept: () => _acceptOffer(_offers[index]),
                onReject: () => _rejectOffer(_offers[index]),
              ),
            ],
        ],
      ),
    );
  }

  Widget _addressRow({
    required IconData icon,
    required Color color,
    required String title,
    required String address,
  }) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(icon, size: 20, color: color),
        const SizedBox(width: AppSpacing.md),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                title,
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
      width: double.infinity,
      padding: const EdgeInsets.all(AppSpacing.lg),
      decoration: BoxDecoration(
        color: AppColors.card,
        borderRadius: BorderRadius.circular(AppRadius.lg),
        boxShadow: AppShadow.soft,
      ),
      child: child,
    );
  }

  String _formatDate(DateTime date) {
    final local = date.toLocal();
    final day = local.day.toString().padLeft(2, '0');
    final month = local.month.toString().padLeft(2, '0');
    final hour = local.hour.toString().padLeft(2, '0');
    final minute = local.minute.toString().padLeft(2, '0');
    return '$day/$month/${local.year} à $hour:$minute';
  }

  String _sizeLabel(String size) {
    switch (size) {
      case 'small':
        return 'petite';
      case 'medium':
        return 'moyenne';
      case 'large':
        return 'grande';
      default:
        return size;
    }
  }
}

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../../../core/network/socket_service.dart';
import '../../../../../core/theme/app_theme.dart';
import '../../../../on_demand_delivery/data/models/delivery_offer_model.dart';
import '../../../../on_demand_delivery/data/models/on_demand_delivery_model.dart';
import '../../../data/models/courier_stats_model.dart';
import '../../../presentation/providers/courier_provider.dart';
import '../../../presentation/widgets/delivery_order_card.dart';
import '../../../presentation/widgets/order_request_sheet.dart';
import '../../data/repositories/courier_on_demand_repository.dart';
import 'courier_on_demand_detail_screen.dart';
import 'courier_offer_form_screen.dart';

class AvailableOnDemandScreen extends StatefulWidget {
  const AvailableOnDemandScreen({super.key});

  @override
  State<AvailableOnDemandScreen> createState() =>
      _AvailableOnDemandScreenState();
}

class _AvailableOnDemandScreenState extends State<AvailableOnDemandScreen> {
  final _repository = CourierOnDemandRepository();
  final _socket = SocketService.instance;
  List<OnDemandDeliveryModel> _deliveries = const [];
  bool _isLoading = true;
  bool _isAvailable = false;
  String? _error;
  final Map<String, OnDemandDeliveryModel> _submittedDeliveries = {};
  final Map<String, DeliveryOfferModel> _submittedOffers = {};
  String? _lastRestaurantOfferId;
  DateTime? _restaurantOfferReceivedAt;
  late final CourierProvider _courierProvider;
  StreamSubscription<Map<String, dynamic>>? _newRequestSubscription;
  StreamSubscription<Map<String, dynamic>>? _offerRejectedSubscription;
  StreamSubscription<Map<String, dynamic>>? _offerAcceptedSubscription;

  @override
  void initState() {
    super.initState();
    _courierProvider = context.read<CourierProvider>();
    _courierProvider.addListener(_onCourierStateChanged);
    _isAvailable =
        _courierProvider.stats.isAvailable &&
        _courierProvider.stats.currentOrderId == null;
    _lastRestaurantOfferId = _courierProvider.pendingOffer?.orderId;
    if (_lastRestaurantOfferId != null) {
      _restaurantOfferReceivedAt = DateTime.now();
    }
    _newRequestSubscription = _socket.onDemandNewStream.listen((_) {
      _load();
    });
    _offerRejectedSubscription = _socket.onDemandOfferRejectedStream.listen((
      data,
    ) {
      final deliveryId = (data['deliveryId'] ?? '').toString();
      if (mounted && _submittedOffers.containsKey(deliveryId)) {
        setState(() {
          _submittedOffers.remove(deliveryId);
          _submittedDeliveries.remove(deliveryId);
        });
      }
      _load();
      if (deliveryId.isEmpty || !mounted) return;
      ScaffoldMessenger.of(context)
        ..hideCurrentSnackBar()
        ..showSnackBar(
          const SnackBar(
            content: Text('Une offre a été attribuée à un autre livreur.'),
          ),
        );
    });
    _offerAcceptedSubscription = _socket.onDemandOfferAcceptedStream.listen((
      data,
    ) {
      final deliveryId = (data['deliveryId'] ?? '').toString();
      if (mounted && _submittedOffers.containsKey(deliveryId)) {
        setState(() {
          _submittedOffers.remove(deliveryId);
          _submittedDeliveries.remove(deliveryId);
        });
        ScaffoldMessenger.of(context)
          ..hideCurrentSnackBar()
          ..showSnackBar(
            const SnackBar(content: Text('Le client a accepté votre offre.')),
          );
      }
      _load();
    });
    WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  @override
  void dispose() {
    _courierProvider.removeListener(_onCourierStateChanged);
    _newRequestSubscription?.cancel();
    _offerRejectedSubscription?.cancel();
    _offerAcceptedSubscription?.cancel();
    super.dispose();
  }

  void _onCourierStateChanged() {
    final available =
        _courierProvider.stats.isAvailable &&
        _courierProvider.stats.currentOrderId == null;
    final pendingOfferId = _courierProvider.pendingOffer?.orderId;
    final availabilityChanged = available != _isAvailable;
    final offerChanged = pendingOfferId != _lastRestaurantOfferId;
    if (!availabilityChanged && !offerChanged) return;
    if (availabilityChanged) _isAvailable = available;
    if (offerChanged) {
      _lastRestaurantOfferId = pendingOfferId;
      _restaurantOfferReceivedAt = pendingOfferId == null
          ? null
          : DateTime.now();
    }
    if (mounted) setState(() {});
    if (availabilityChanged) _load();
  }

  Future<void> _load() async {
    if (!mounted) return;
    final provider = context.read<CourierProvider>();
    final available =
        provider.stats.isAvailable && provider.stats.currentOrderId == null;
    if (!available) {
      setState(() {
        _deliveries = const [];
        _isLoading = false;
        _error = null;
      });
      return;
    }

    setState(() {
      _isLoading = true;
      _error = null;
    });
    try {
      final deliveries = await _repository.fetchAvailable();
      if (!mounted) return;
      setState(() {
        _deliveries = deliveries;
        _isLoading = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _error = error.toString().replaceFirst('Exception: ', '');
        _isLoading = false;
      });
    }
  }

  Future<void> _openOfferForm(OnDemandDeliveryModel delivery) async {
    final offer = await Navigator.of(context).push<DeliveryOfferModel>(
      MaterialPageRoute<DeliveryOfferModel>(
        builder: (_) => CourierOfferFormScreen(delivery: delivery),
      ),
    );
    if (offer != null && mounted) {
      setState(() {
        _submittedDeliveries[delivery.id] = delivery;
        _submittedOffers[delivery.id] = offer;
      });
      await _load();
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Votre offre a été envoyée au client.')),
      );
    }
  }

  Future<void> _openDetails(
    OnDemandDeliveryModel delivery, {
    DeliveryOfferModel? submittedOffer,
  }) {
    return Navigator.of(context).push<void>(
      MaterialPageRoute<void>(
        builder: (_) => CourierOnDemandDetailScreen(
          delivery: delivery,
          submittedOffer: submittedOffer,
        ),
      ),
    );
  }

  Future<void> _respondToRestaurantOffer() async {
    final offer = _courierProvider.pendingOffer;
    if (offer == null) return;
    await OrderRequestSheet.show(
      context,
      offer: offer,
      onAccept: (etaMinutes) =>
          context.read<CourierProvider>().acceptPending(etaMinutes: etaMinutes),
      onReject: () => context.read<CourierProvider>().rejectPending(),
    );
  }

  @override
  Widget build(BuildContext context) {
    final restaurantOffer = context.watch<CourierProvider>().pendingOffer;
    final hasSubmittedOffer = _submittedOffers.isNotEmpty;
    return Scaffold(
      backgroundColor: AppColors.bg,
      appBar: AppBar(
        backgroundColor: AppColors.black,
        foregroundColor: Colors.white,
        title: const Text(
          'Demandes disponibles',
          style: TextStyle(fontWeight: FontWeight.w900),
        ),
        actions: [
          IconButton(
            onPressed: _load,
            tooltip: 'Actualiser',
            icon: const Icon(Icons.refresh_rounded),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _load,
        color: AppColors.orangeDark,
        child: !_isAvailable && !hasSubmittedOffer && restaurantOffer == null
            ? ListView(
                physics: const AlwaysScrollableScrollPhysics(),
                children: const [
                  SizedBox(height: 420, child: _AvailabilityMessage()),
                ],
              )
            : _isLoading &&
                  _deliveries.isEmpty &&
                  !hasSubmittedOffer &&
                  restaurantOffer == null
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
            : _error != null &&
                  _deliveries.isEmpty &&
                  !hasSubmittedOffer &&
                  restaurantOffer == null
            ? ListView(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: const EdgeInsets.all(AppSpacing.xl),
                children: [
                  const SizedBox(height: 110),
                  const Icon(
                    Icons.cloud_off_rounded,
                    color: AppColors.textTertiary,
                    size: 48,
                  ),
                  const SizedBox(height: AppSpacing.md),
                  Text(
                    _error!,
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      color: AppColors.textSecondary,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.md),
                  OutlinedButton(
                    onPressed: _load,
                    child: const Text('Réessayer'),
                  ),
                ],
              )
            : _deliveries.isEmpty &&
                  !hasSubmittedOffer &&
                  restaurantOffer == null
            ? ListView(
                physics: const AlwaysScrollableScrollPhysics(),
                children: const [
                  SizedBox(height: 420, child: _EmptyRequests()),
                ],
              )
            : _buildRequestList(restaurantOffer),
      ),
    );
  }

  Widget _buildRequestList(PendingOrderOffer? restaurantOffer) {
    final entries = <({DateTime createdAt, Widget child})>[];
    for (final delivery in _deliveries) {
      entries.add((
        createdAt: delivery.createdAt,
        child: _availableDeliveryCard(delivery),
      ));
    }
    for (final entry in _submittedOffers.entries) {
      final delivery = _submittedDeliveries[entry.key];
      if (delivery == null) continue;
      entries.add((
        createdAt: entry.value.createdAt,
        child: DeliveryOrderCard(
          typeLabel: 'À la demande',
          reference: delivery.reference,
          description: delivery.description,
          pickupLabel: 'Pickup',
          pickupAddress: delivery.pickupAddress.address,
          dropoffLabel: 'Destination',
          dropoffAddress: delivery.dropoffAddress.address,
          statusLabel: 'En attente d’acceptation client',
          statusColor: AppColors.warning,
          distanceKm: delivery.courierDistanceKm,
          price: entry.value.amount,
          onTap: () => _openDetails(delivery, submittedOffer: entry.value),
          action: OutlinedButton(
            onPressed: () =>
                _openDetails(delivery, submittedOffer: entry.value),
            child: const Text('Voir le suivi'),
          ),
        ),
      ));
    }
    if (restaurantOffer != null) {
      entries.add((
        createdAt: _restaurantOfferReceivedAt ?? DateTime.now(),
        child: DeliveryOrderCard(
          typeLabel: 'Restaurant',
          reference: restaurantOffer.reference,
          description:
              '${restaurantOffer.itemsCount} article(s) • ${restaurantOffer.customerName}',
          pickupLabel: restaurantOffer.storeName,
          pickupAddress: restaurantOffer.storeAddress,
          dropoffLabel: 'Livraison',
          dropoffAddress: restaurantOffer.customerAddress,
          statusLabel: 'Nouvelle demande',
          statusColor: AppColors.warning,
          price: restaurantOffer.deliveryFee,
          action: SizedBox(
            width: double.infinity,
            child: FilledButton(
              onPressed: _respondToRestaurantOffer,
              style: FilledButton.styleFrom(
                backgroundColor: AppColors.yellow,
                foregroundColor: AppColors.black,
                minimumSize: const Size.fromHeight(44),
              ),
              child: const Text('Répondre à la demande'),
            ),
          ),
        ),
      ));
    }
    entries.sort((a, b) => b.createdAt.compareTo(a.createdAt));

    return ListView.separated(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.lg,
        AppSpacing.lg,
        AppSpacing.lg,
        AppSpacing.xl,
      ),
      itemCount: entries.length,
      separatorBuilder: (_, _) => const SizedBox(height: AppSpacing.md),
      itemBuilder: (context, index) => entries[index].child,
    );
  }

  Widget _availableDeliveryCard(OnDemandDeliveryModel delivery) {
    return DeliveryOrderCard(
      typeLabel: 'À la demande',
      reference: delivery.reference,
      description: delivery.description,
      pickupLabel: 'Pickup',
      pickupAddress: delivery.pickupAddress.address,
      dropoffLabel: 'Destination',
      dropoffAddress: delivery.dropoffAddress.address,
      statusLabel: 'Disponible',
      statusColor: AppColors.info,
      distanceKm: delivery.courierDistanceKm,
      onTap: () => _openDetails(delivery),
      action: Row(
        children: [
          Expanded(
            child: OutlinedButton(
              onPressed: () => _openDetails(delivery),
              style: OutlinedButton.styleFrom(
                minimumSize: const Size.fromHeight(44),
              ),
              child: const Text('Détails'),
            ),
          ),
          const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: FilledButton(
              onPressed: () => _openOfferForm(delivery),
              style: FilledButton.styleFrom(
                backgroundColor: AppColors.yellow,
                foregroundColor: AppColors.black,
                minimumSize: const Size.fromHeight(44),
              ),
              child: const Text('Proposer un prix'),
            ),
          ),
        ],
      ),
    );
  }
}

class _AvailabilityMessage extends StatelessWidget {
  const _AvailabilityMessage();

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.xl),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            const Icon(
              Icons.power_settings_new_rounded,
              color: AppColors.textTertiary,
              size: 48,
            ),
            const SizedBox(height: AppSpacing.md),
            const Text(
              'Passez en ligne pour voir les demandes',
              textAlign: TextAlign.center,
              style: TextStyle(
                color: AppColors.textPrimary,
                fontSize: 16,
                fontWeight: FontWeight.w900,
              ),
            ),
            const SizedBox(height: AppSpacing.sm),
            const Text(
              'Activez votre disponibilité depuis le tableau de bord.',
              textAlign: TextAlign.center,
              style: TextStyle(color: AppColors.textSecondary),
            ),
          ],
        ),
      ),
    );
  }
}

class _EmptyRequests extends StatelessWidget {
  const _EmptyRequests();

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.xl),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Container(
              padding: const EdgeInsets.all(AppSpacing.lg),
              decoration: BoxDecoration(
                color: AppColors.yellow.withValues(alpha: 0.18),
                shape: BoxShape.circle,
              ),
              child: const Icon(
                Icons.local_shipping_outlined,
                color: AppColors.orangeDark,
                size: 42,
              ),
            ),
            const SizedBox(height: AppSpacing.lg),
            const Text(
              'Aucune demande disponible',
              textAlign: TextAlign.center,
              style: TextStyle(
                color: AppColors.textPrimary,
                fontSize: 16,
                fontWeight: FontWeight.w900,
              ),
            ),
            const SizedBox(height: AppSpacing.sm),
            const Text(
              'Les nouvelles demandes apparaîtront ici.',
              textAlign: TextAlign.center,
              style: TextStyle(color: AppColors.textSecondary),
            ),
          ],
        ),
      ),
    );
  }
}

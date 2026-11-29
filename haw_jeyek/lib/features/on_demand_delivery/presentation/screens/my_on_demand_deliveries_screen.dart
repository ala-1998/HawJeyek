import 'package:flutter/material.dart';

import '../../../../core/theme/app_theme.dart';
import '../../data/models/on_demand_delivery_model.dart';
import '../../data/repositories/on_demand_delivery_repository.dart';
import 'create_on_demand_delivery_screen.dart';
import 'on_demand_delivery_detail_screen.dart';

class MyOnDemandDeliveriesScreen extends StatefulWidget {
  const MyOnDemandDeliveriesScreen({super.key});

  @override
  State<MyOnDemandDeliveriesScreen> createState() =>
      _MyOnDemandDeliveriesScreenState();
}

class _MyOnDemandDeliveriesScreenState
    extends State<MyOnDemandDeliveriesScreen> {
  final _repository = OnDemandDeliveryRepository();
  List<OnDemandDeliveryModel> _deliveries = const [];
  bool _isLoading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _loadDeliveries();
  }

  Future<void> _loadDeliveries() async {
    setState(() {
      _isLoading = true;
      _error = null;
    });
    try {
      final deliveries = await _repository.fetchMyDeliveries();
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

  Future<void> _createDelivery() async {
    await Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => const CreateOnDemandDeliveryScreen(),
      ),
    );
    if (mounted) await _loadDeliveries();
  }

  Future<void> _openDelivery(OnDemandDeliveryModel delivery) async {
    await Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => OnDemandDeliveryDetailScreen(delivery: delivery),
      ),
    );
    if (mounted) await _loadDeliveries();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.bg,
      appBar: AppBar(
        backgroundColor: AppColors.black,
        foregroundColor: Colors.white,
        title: const Text(
          'Mes demandes',
          style: TextStyle(fontWeight: FontWeight.w900),
        ),
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _createDelivery,
        backgroundColor: AppColors.yellow,
        foregroundColor: AppColors.black,
        icon: const Icon(Icons.add_rounded),
        label: const Text(
          'Nouvelle demande',
          style: TextStyle(fontWeight: FontWeight.w900),
        ),
      ),
      body: RefreshIndicator(
        onRefresh: _loadDeliveries,
        color: AppColors.orangeDark,
        child: _isLoading && _deliveries.isEmpty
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
            : _error != null && _deliveries.isEmpty
            ? ListView(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: const EdgeInsets.all(AppSpacing.xl),
                children: [
                  const SizedBox(height: 120),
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
                    onPressed: _loadDeliveries,
                    child: const Text('Réessayer'),
                  ),
                ],
              )
            : _deliveries.isEmpty
            ? ListView(
                physics: const AlwaysScrollableScrollPhysics(),
                children: [
                  SizedBox(
                    height: MediaQuery.sizeOf(context).height * 0.62,
                    child: _emptyState(),
                  ),
                ],
              )
            : ListView.separated(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.lg,
                  AppSpacing.lg,
                  AppSpacing.lg,
                  AppSpacing.lg,
                ),
                itemCount: _deliveries.length,
                separatorBuilder: (_, _) =>
                    const SizedBox(height: AppSpacing.md),
                itemBuilder: (context, index) {
                  final delivery = _deliveries[index];
                  return _DeliveryTile(
                    delivery: delivery,
                    onTap: () => _openDelivery(delivery),
                  );
                },
              ),
      ),
    );
  }

  Widget _emptyState() {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.xl),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Container(
              padding: const EdgeInsets.all(AppSpacing.xl),
              decoration: BoxDecoration(
                color: AppColors.yellow.withValues(alpha: 0.18),
                shape: BoxShape.circle,
              ),
              child: const Icon(
                Icons.local_shipping_outlined,
                size: 46,
                color: AppColors.orangeDark,
              ),
            ),
            const SizedBox(height: AppSpacing.lg),
            const Text(
              'Aucune demande pour le moment',
              textAlign: TextAlign.center,
              style: TextStyle(
                color: AppColors.textPrimary,
                fontSize: 17,
                fontWeight: FontWeight.w900,
              ),
            ),
            const SizedBox(height: AppSpacing.sm),
            const Text(
              'Créez une demande et recevez des offres de livreurs.',
              textAlign: TextAlign.center,
              style: TextStyle(color: AppColors.textSecondary, height: 1.4),
            ),
          ],
        ),
      ),
    );
  }
}

class _DeliveryTile extends StatelessWidget {
  final OnDemandDeliveryModel delivery;
  final VoidCallback onTap;

  const _DeliveryTile({required this.delivery, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AppColors.card,
      borderRadius: BorderRadius.circular(AppRadius.lg),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(AppRadius.lg),
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.lg),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          delivery.reference,
                          style: const TextStyle(
                            color: AppColors.textSecondary,
                            fontSize: 11,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        const SizedBox(height: AppSpacing.xs),
                        Text(
                          delivery.description,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            color: AppColors.textPrimary,
                            fontSize: 15,
                            fontWeight: FontWeight.w900,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: AppSpacing.sm),
                  _StatusBadge(delivery: delivery),
                ],
              ),
              const SizedBox(height: AppSpacing.md),
              _AddressLine(
                icon: Icons.trip_origin_rounded,
                color: AppColors.orangeDark,
                address: delivery.pickupAddress.address,
              ),
              const SizedBox(height: AppSpacing.xs),
              _AddressLine(
                icon: Icons.location_on_rounded,
                color: AppColors.success,
                address: delivery.dropoffAddress.address,
              ),
              if (delivery.finalPrice != null) ...[
                const SizedBox(height: AppSpacing.md),
                Align(
                  alignment: Alignment.centerRight,
                  child: Text(
                    '${delivery.finalPrice!.toStringAsFixed(2)} DT',
                    style: const TextStyle(
                      color: AppColors.orangeDark,
                      fontSize: 16,
                      fontWeight: FontWeight.w900,
                    ),
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class _AddressLine extends StatelessWidget {
  final IconData icon;
  final Color color;
  final String address;

  const _AddressLine({
    required this.icon,
    required this.color,
    required this.address,
  });

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Icon(icon, size: 15, color: color),
        const SizedBox(width: AppSpacing.sm),
        Expanded(
          child: Text(
            address,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(
              color: AppColors.textSecondary,
              fontSize: 12,
              fontWeight: FontWeight.w600,
            ),
          ),
        ),
      ],
    );
  }
}

class _StatusBadge extends StatelessWidget {
  final OnDemandDeliveryModel delivery;

  const _StatusBadge({required this.delivery});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 6),
      decoration: BoxDecoration(
        color: delivery.statusColor.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(AppRadius.pill),
      ),
      child: Text(
        delivery.statusLabel,
        style: TextStyle(
          color: delivery.statusColor,
          fontSize: 10,
          fontWeight: FontWeight.w900,
        ),
      ),
    );
  }
}

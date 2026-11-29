import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../../core/theme/app_theme.dart';
import '../../on_demand/data/repositories/courier_on_demand_repository.dart';
import '../../on_demand/presentation/screens/courier_on_demand_detail_screen.dart';
import '../providers/courier_provider.dart';
import '../widgets/order_request_sheet.dart';
import 'active_delivery_screen.dart';

class CourierDashboardScreen extends StatefulWidget {
  final bool showPendingOfferDialog;

  const CourierDashboardScreen({super.key, this.showPendingOfferDialog = true});

  @override
  State<CourierDashboardScreen> createState() => _CourierDashboardScreenState();
}

class _CourierDashboardScreenState extends State<CourierDashboardScreen> {
  String? _shownOfferId;
  bool _navigatingToDelivery = false;
  bool _hasAutoNavigatedOnce = false;

  void _autoNavigateToDelivery(String orderId) {
    if (_navigatingToDelivery) return;
    _navigatingToDelivery = true;

    WidgetsBinding.instance.addPostFrameCallback((_) async {
      if (!mounted) return;
      Widget destination = const ActiveDeliveryScreen();
      try {
        final assignments = await CourierOnDemandRepository()
            .fetchMyAssignments();
        for (final assignment in assignments) {
          if (assignment.id == orderId && assignment.isActive) {
            destination = CourierOnDemandDetailScreen(delivery: assignment);
            break;
          }
        }
      } catch (error) {
        debugPrint('[Courier] Could not inspect on-demand assignment: $error');
      }
      if (!mounted) return;
      await Navigator.of(
        context,
      ).push(MaterialPageRoute(builder: (_) => destination));
      if (!mounted) return;
      _navigatingToDelivery = false;
      await context.read<CourierProvider>().refresh();

      if (!mounted) return;
      final newId = context.read<CourierProvider>().stats.currentOrderId;
      if (newId == null) {
        _hasAutoNavigatedOnce = false;
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final provider = context.watch<CourierProvider>();

    // ✅ Auto-navigation si une course est en cours
    final currentOrderId = provider.stats.currentOrderId;
    if (currentOrderId != null &&
        !_navigatingToDelivery &&
        !_hasAutoNavigatedOnce) {
      _hasAutoNavigatedOnce = true;
      _autoNavigateToDelivery(currentOrderId);
    }

    // ✅ Popup nouvelle offre
    final offer = provider.pendingOffer;
    if (widget.showPendingOfferDialog &&
        offer != null &&
        offer.orderId != _shownOfferId) {
      _shownOfferId = offer.orderId;
      WidgetsBinding.instance.addPostFrameCallback((_) async {
        if (!mounted) return;
        await OrderRequestSheet.show(
          context,
          offer: offer,
          onAccept: (etaMinutes) => context
              .read<CourierProvider>()
              .acceptPending(etaMinutes: etaMinutes),
          onReject: () => context.read<CourierProvider>().rejectPending(),
        );
        if (!mounted) return;
        _shownOfferId = null;
      });
    }

    return Scaffold(
      backgroundColor: AppColors.bg,
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: () => context.read<CourierProvider>().refresh(),
          color: AppColors.orangeDark,
          child: ListView(
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
            children: [
              // Header
              Row(
                children: [
                  GestureDetector(
                    onTap: () {}, // Le profil est géré par l'onglet
                    child: Container(
                      width: 52,
                      height: 52,
                      decoration: BoxDecoration(
                        gradient: AppColors.brandGradient,
                        borderRadius: BorderRadius.circular(16),
                        boxShadow: AppShadow.yellowGlow,
                      ),
                      alignment: Alignment.center,
                      child: const Icon(
                        Icons.person_rounded,
                        color: Colors.black,
                        size: 26,
                      ),
                    ),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'Bonjour,',
                          style: TextStyle(
                            fontSize: 12,
                            color: AppColors.textTertiary,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        const SizedBox(height: 2),
                        const Text(
                          'Prêt à livrer ?',
                          style: TextStyle(
                            fontSize: 18,
                            fontWeight: FontWeight.w900,
                            height: 1.1,
                          ),
                        ),
                      ],
                    ),
                  ),
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 8,
                    ),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: Row(
                      children: [
                        const Icon(
                          Icons.star_rounded,
                          color: AppColors.yellow,
                          size: 18,
                        ),
                        const SizedBox(width: 4),
                        Text(
                          provider.stats.ratingAvg.toStringAsFixed(1),
                          style: const TextStyle(
                            fontWeight: FontWeight.w900,
                            fontSize: 13,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 20),

              // Toggle Online
              _AvailabilityCard(
                isAvailable: provider.stats.isAvailable,
                loading: provider.loading,
                onChanged: (value) async {
                  final ok = await context
                      .read<CourierProvider>()
                      .setAvailability(value);
                  if (!context.mounted || ok) return;
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(
                      content: Text(
                        provider.error ??
                            'Impossible de changer la disponibilité.',
                      ),
                      backgroundColor: AppColors.danger,
                    ),
                  );
                },
              ),
              const SizedBox(height: 20),

              // Stats
              const Text(
                'Aujourd\'hui',
                style: TextStyle(fontSize: 15, fontWeight: FontWeight.w900),
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: _StatCard(
                      icon: Icons.payments_rounded,
                      label: 'Gains',
                      value:
                          '${provider.stats.earningsToday.toStringAsFixed(2)} DT',
                      color: AppColors.success,
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: _StatCard(
                      icon: Icons.delivery_dining_rounded,
                      label: 'Livraisons',
                      value: '${provider.stats.deliveriesToday}',
                      color: AppColors.orangeDark,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 20),

              // Course en cours (si assigné)
              if (currentOrderId != null)
                _ActiveOrderCard(
                  orderId: currentOrderId,
                  onResume: () => _autoNavigateToDelivery(currentOrderId),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

// ---------- Widgets ----------

class _AvailabilityCard extends StatelessWidget {
  final bool isAvailable;
  final bool loading;
  final ValueChanged<bool> onChanged;

  const _AvailabilityCard({
    required this.isAvailable,
    required this.loading,
    required this.onChanged,
  });

  @override
  Widget build(BuildContext context) {
    final color = isAvailable ? AppColors.success : Colors.grey;

    return AnimatedContainer(
      duration: const Duration(milliseconds: 250),
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: isAvailable
            ? AppColors.success.withValues(alpha: 0.08)
            : Colors.white,
        borderRadius: BorderRadius.circular(AppRadius.xl),
        border: Border.all(
          color: isAvailable
              ? AppColors.success.withValues(alpha: 0.4)
              : Colors.transparent,
          width: 1.5,
        ),
      ),
      child: Row(
        children: [
          Container(
            width: 48,
            height: 48,
            decoration: BoxDecoration(
              color: color.withValues(alpha: 0.15),
              shape: BoxShape.circle,
            ),
            child: Icon(
              isAvailable
                  ? Icons.electric_bolt_rounded
                  : Icons.power_settings_new_rounded,
              color: color,
              size: 26,
            ),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  isAvailable ? 'En ligne' : 'Hors ligne',
                  style: TextStyle(
                    fontWeight: FontWeight.w900,
                    fontSize: 16,
                    color: isAvailable
                        ? AppColors.success
                        : Colors.grey.shade700,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  isAvailable
                      ? 'Vous recevez des courses'
                      : 'Activez pour recevoir des commandes',
                  style: const TextStyle(
                    fontSize: 12,
                    color: AppColors.textSecondary,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
            ),
          ),
          if (loading)
            const SizedBox(
              width: 22,
              height: 22,
              child: CircularProgressIndicator(
                strokeWidth: 2.4,
                color: AppColors.orangeDark,
              ),
            )
          else
            Switch(
              value: isAvailable,
              onChanged: onChanged,
              activeThumbColor: AppColors.success,
            ),
        ],
      ),
    );
  }
}

class _StatCard extends StatelessWidget {
  final IconData icon;
  final String label;
  final String value;
  final Color color;

  const _StatCard({
    required this.icon,
    required this.label,
    required this.value,
    required this.color,
  });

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
          Container(
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: color.withValues(alpha: 0.12),
              borderRadius: BorderRadius.circular(12),
            ),
            child: Icon(icon, color: color, size: 20),
          ),
          const SizedBox(height: 12),
          Text(
            value,
            style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w900),
          ),
          Text(
            label,
            style: const TextStyle(
              fontSize: 12,
              color: AppColors.textSecondary,
              fontWeight: FontWeight.w600,
            ),
          ),
        ],
      ),
    );
  }
}

class _ActiveOrderCard extends StatelessWidget {
  final String orderId;
  final VoidCallback onResume;

  const _ActiveOrderCard({required this.orderId, required this.onResume});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        gradient: AppColors.brandGradient,
        borderRadius: BorderRadius.circular(AppRadius.xl),
        boxShadow: AppShadow.yellowGlow,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: Colors.black.withValues(alpha: 0.15),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: const Icon(
                  Icons.delivery_dining_rounded,
                  color: Colors.black,
                  size: 22,
                ),
              ),
              const SizedBox(width: 12),
              const Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Course en cours',
                      style: TextStyle(
                        fontWeight: FontWeight.w900,
                        fontSize: 16,
                        color: Colors.black,
                      ),
                    ),
                    Text(
                      'Reprenez votre livraison',
                      style: TextStyle(
                        fontSize: 12,
                        color: Colors.black54,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          SizedBox(
            width: double.infinity,
            height: 48,
            child: ElevatedButton.icon(
              onPressed: onResume,
              style: ElevatedButton.styleFrom(
                backgroundColor: Colors.black,
                foregroundColor: AppColors.yellow,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(AppRadius.md),
                ),
                elevation: 0,
              ),
              icon: const Icon(Icons.arrow_forward_rounded, size: 20),
              label: const Text(
                'Reprendre',
                style: TextStyle(fontWeight: FontWeight.w900, fontSize: 15),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

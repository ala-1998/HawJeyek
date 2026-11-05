import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../../core/theme/app_theme.dart';
import '../../../../core/widgets/hawjeyek_logo.dart';
import '../../data/models/merchant_order_summary.dart';
import '../providers/merchant_provider.dart';
import 'merchant_menu_screen.dart';
import 'merchant_stats_screen.dart';

class MerchantHomeScreen extends StatefulWidget {
  static const String routeName = '/merchant/home';

  const MerchantHomeScreen({super.key});

  @override
  State<MerchantHomeScreen> createState() => _MerchantHomeScreenState();
}

class _MerchantHomeScreenState extends State<MerchantHomeScreen>
    with SingleTickerProviderStateMixin {
  late final TabController _tabController;
  String? _lastSnackOfferId;

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 3, vsync: this);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      context.read<MerchantProvider>().refresh();
    });
  }

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final provider = context.watch<MerchantProvider>();

    final needsConfirmation =
    provider.orders.where((o) => o.needsPrepConfirmation).toList();
    final preparing = provider.orders.where((o) => o.isAccepted).toList();
    final inProgress = provider.orders
        .where((o) =>
    o.isArrived || o.isPickedUp || o.isDriverAccepted)
        .where((o) => !o.needsPrepConfirmation)
        .toList();

    // Snackbar pour nouvelle commande
    if (needsConfirmation.isNotEmpty) {
      final firstId = needsConfirmation.first.id;
      if (_lastSnackOfferId != firstId) {
        _lastSnackOfferId = firstId;
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (!mounted) return;
          _showNewOrderSnack(needsConfirmation.length);
        });
      }
    }

    return Scaffold(
      backgroundColor: AppColors.bg,
      body: SafeArea(
        child: Column(
          children: [
            // ---------- Header ----------
            _Header(
              merchantName: provider.stores.isNotEmpty
                  ? provider.stores.first.name
                  : 'Mon commerce',
              notificationCount: needsConfirmation.length,
              onProfile: () =>
                  Navigator.of(context).pushNamed('/profile'),
              onRefresh: () => context.read<MerchantProvider>().refresh(),
            ),

            // ---------- Toggle Open/Closed ----------
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 4, 20, 12),
              child: _OpenToggleCard(
                isOpen: provider.allStoresOpen,
                loading: provider.togglingStore,
                storeCount: provider.stores.length,
                onChanged: (value) async {
                  final ok = await context
                      .read<MerchantProvider>()
                      .toggleStoreOpen(value);
                  if (!ok && mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(
                        content: Text(
                          provider.error ??
                              'Impossible de changer l\'état.',
                        ),
                        backgroundColor: AppColors.danger,
                      ),
                    );
                  }
                },
              ),
            ),

            // ---------- Tabs ----------
            Container(
              margin: const EdgeInsets.symmetric(horizontal: 20),
              padding: const EdgeInsets.all(4),
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(AppRadius.pill),
              ),
              child: TabBar(
                controller: _tabController,
                indicator: BoxDecoration(
                  color: AppColors.yellow,
                  borderRadius: BorderRadius.circular(AppRadius.pill),
                ),
                indicatorSize: TabBarIndicatorSize.tab,
                dividerColor: Colors.transparent,
                labelColor: Colors.black,
                unselectedLabelColor: AppColors.textSecondary,
                labelStyle: const TextStyle(
                  fontWeight: FontWeight.w900,
                  fontSize: 12.5,
                ),
                unselectedLabelStyle: const TextStyle(
                  fontWeight: FontWeight.w700,
                  fontSize: 12.5,
                ),
                tabs: [
                  Tab(height: 42, text: 'À confirmer (${needsConfirmation.length})'),
                  Tab(height: 42, text: 'Prépa (${preparing.length})'),
                  Tab(height: 42, text: 'En cours (${inProgress.length})'),
                ],
              ),
            ),
            const SizedBox(height: 12),

            // ---------- Contenu ----------
            Expanded(
              child: RefreshIndicator(
                onRefresh: () => context.read<MerchantProvider>().refresh(),
                color: AppColors.orangeDark,
                child: provider.loading && provider.orders.isEmpty
                    ? const Center(
                  child: CircularProgressIndicator(
                    color: AppColors.orangeDark,
                  ),
                )
                    : TabBarView(
                  controller: _tabController,
                  children: [
                    _OrdersList(
                      orders: needsConfirmation,
                      emptyIcon: Icons.inbox_rounded,
                      emptyLabel:
                      'Aucune commande à confirmer.\nElles apparaîtront dès qu\'un livreur sera assigné.',
                      onMerchantAccept: (id) =>
                          _openPrepTimeSheet(id),
                    ),
                    _OrdersList(
                      orders: preparing,
                      emptyIcon: Icons.restaurant_rounded,
                      emptyLabel: 'Aucune commande en préparation',
                    ),
                    _OrdersList(
                      orders: inProgress,
                      emptyIcon: Icons.delivery_dining_rounded,
                      emptyLabel: 'Aucune livraison en cours',
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  void _showNewOrderSnack(int count) {
    if (_tabController.index == 0) return;

    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        duration: const Duration(seconds: 4),
        backgroundColor: AppColors.black,
        content: Row(
          children: [
            Container(
              padding: const EdgeInsets.all(6),
              decoration: BoxDecoration(
                color: AppColors.yellow.withOpacity(0.2),
                borderRadius: BorderRadius.circular(8),
              ),
              child: const Icon(
                Icons.assignment_turned_in_rounded,
                color: AppColors.yellow,
                size: 18,
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                'Livreur assigné ! $count commande(s) à confirmer',
                style: const TextStyle(
                  fontWeight: FontWeight.w700,
                  color: Colors.white,
                ),
              ),
            ),
          ],
        ),
        action: SnackBarAction(
          label: 'Voir',
          textColor: AppColors.yellow,
          onPressed: () => _tabController.animateTo(0),
        ),
      ),
    );
  }

  Future<void> _openPrepTimeSheet(String orderId) async {
    final minutes = await showModalBottomSheet<int>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => const _PrepTimeSheet(),
    );
    if (minutes == null || !mounted) return;

    final ok = await context
        .read<MerchantProvider>()
        .merchantAcceptOrder(orderId, minutes);

    if (!mounted) return;

    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          ok
              ? 'Commande acceptée — préparation en $minutes min'
              : (context.read<MerchantProvider>().error ?? 'Erreur'),
        ),
        backgroundColor: ok ? AppColors.success : AppColors.danger,
      ),
    );
  }
}

// ---------- Header ----------

class _Header extends StatelessWidget {
  final String merchantName;
  final int notificationCount;
  final VoidCallback onProfile;
  final VoidCallback onRefresh;

  const _Header({
    required this.merchantName,
    required this.notificationCount,
    required this.onProfile,
    required this.onRefresh,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 12, 20, 8),
      child: Row(
        children: [
          GestureDetector(
            onTap: onProfile,
            child: const HawJeyekLogoSmall(size: 46),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Commerçant',
                  style: TextStyle(
                    fontSize: 11.5,
                    color: AppColors.textTertiary,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  merchantName,
                  style: const TextStyle(
                    fontWeight: FontWeight.w900,
                    fontSize: 17,
                    height: 1.1,
                  ),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
              ],
            ),
          ),
          IconButton(
            onPressed: () => Navigator.of(context).push(
              MaterialPageRoute(
                builder: (_) => const MerchantStatsScreen(),
              ),
            ),
            icon: const Icon(Icons.bar_chart_rounded),
            style: IconButton.styleFrom(
              backgroundColor: AppColors.surface,
              padding: const EdgeInsets.all(10),
            ),
          ),

          IconButton(
            onPressed: () {
              final provider = context.read<MerchantProvider>();
              if (provider.stores.isEmpty) return;
              Navigator.of(context).push(
                MaterialPageRoute(
                  builder: (_) => MerchantMenuScreen(
                    storeId: provider.stores.first.id,
                    storeName: provider.stores.first.name,
                  ),
                ),
              );
            },
            icon: const Icon(Icons.restaurant_menu_rounded),
            style: IconButton.styleFrom(
              backgroundColor: AppColors.surface,
              padding: const EdgeInsets.all(10),
            ),
          ),
          IconButton(
            onPressed: onRefresh,
            icon: const Icon(Icons.refresh_rounded),
            style: IconButton.styleFrom(
              backgroundColor: AppColors.surface,
              padding: const EdgeInsets.all(10),
            ),
          ),
          const SizedBox(width: 6),
          Stack(
            clipBehavior: Clip.none,
            children: [
              IconButton(
                onPressed: () {},
                icon: const Icon(Icons.notifications_none_rounded),
                style: IconButton.styleFrom(
                  backgroundColor: AppColors.surface,
                  padding: const EdgeInsets.all(10),
                ),
              ),
              if (notificationCount > 0)
                Positioned(
                  right: 4,
                  top: 4,
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 5,
                      vertical: 2,
                    ),
                    constraints: const BoxConstraints(minWidth: 18),
                    decoration: BoxDecoration(
                      color: AppColors.danger,
                      borderRadius: BorderRadius.circular(10),
                      border: Border.all(color: Colors.white, width: 1.5),
                    ),
                    child: Text(
                      '$notificationCount',
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 10,
                        fontWeight: FontWeight.w900,
                        height: 1.2,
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

// ---------- Open/Closed Toggle ----------

class _OpenToggleCard extends StatelessWidget {
  final bool isOpen;
  final bool loading;
  final int storeCount;
  final ValueChanged<bool> onChanged;

  const _OpenToggleCard({
    required this.isOpen,
    required this.loading,
    required this.storeCount,
    required this.onChanged,
  });

  @override
  Widget build(BuildContext context) {
    final color = isOpen ? AppColors.success : AppColors.danger;

    return AnimatedContainer(
      duration: const Duration(milliseconds: 250),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(AppRadius.lg),
        border: Border.all(
          color: color.withOpacity(isOpen ? 0.4 : 0.2),
          width: isOpen ? 1.5 : 1,
        ),
      ),
      child: Row(
        children: [
          Container(
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: color.withOpacity(0.12),
              borderRadius: BorderRadius.circular(12),
            ),
            child: Icon(
              isOpen ? Icons.storefront_rounded : Icons.do_not_disturb_on,
              color: color,
              size: 22,
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  isOpen ? 'Restaurant ouvert' : 'Restaurant fermé',
                  style: TextStyle(
                    fontWeight: FontWeight.w900,
                    fontSize: 14.5,
                    color: color,
                  ),
                ),
                Text(
                  isOpen
                      ? 'Vous recevez des commandes'
                      : 'Vous ne recevez pas de commandes',
                  style: const TextStyle(
                    fontSize: 11.5,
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
              value: isOpen,
              onChanged: storeCount == 0 ? null : onChanged,
              activeColor: AppColors.success,
            ),
        ],
      ),
    );
  }
}

// ---------- Orders List ----------

class _OrdersList extends StatelessWidget {
  final List<MerchantOrderSummary> orders;
  final IconData emptyIcon;
  final String emptyLabel;
  final Future<void> Function(String orderId)? onMerchantAccept;

  const _OrdersList({
    required this.orders,
    required this.emptyIcon,
    required this.emptyLabel,
    this.onMerchantAccept,
  });

  @override
  Widget build(BuildContext context) {
    if (orders.isEmpty) {
      return ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        children: [
          SizedBox(height: MediaQuery.of(context).size.height * 0.15),
          Center(
            child: Column(
              children: [
                Container(
                  padding: const EdgeInsets.all(24),
                  decoration: BoxDecoration(
                    color: AppColors.yellow.withOpacity(0.15),
                    shape: BoxShape.circle,
                  ),
                  child: Icon(
                    emptyIcon,
                    size: 48,
                    color: AppColors.orangeDark,
                  ),
                ),
                const SizedBox(height: 16),
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 40),
                  child: Text(
                    emptyLabel,
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      color: AppColors.textSecondary,
                      fontSize: 14,
                      height: 1.5,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      );
    }

    return ListView.builder(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(20, 4, 20, 100),
      itemCount: orders.length,
      itemBuilder: (_, i) => Padding(
        padding: const EdgeInsets.only(bottom: 14),
        child: _MerchantOrderCard(
          order: orders[i],
          onMerchantAccept: onMerchantAccept == null
              ? null
              : () => onMerchantAccept!(orders[i].id),
        ),
      ),
    );
  }
}

// ---------- Order Card ----------

class _MerchantOrderCard extends StatefulWidget {
  final MerchantOrderSummary order;
  final Future<void> Function()? onMerchantAccept;

  const _MerchantOrderCard({
    required this.order,
    this.onMerchantAccept,
  });

  @override
  State<_MerchantOrderCard> createState() => _MerchantOrderCardState();
}

class _MerchantOrderCardState extends State<_MerchantOrderCard> {
  bool _busy = false;

  Future<void> _run(Future<void> Function()? action) async {
    if (action == null || _busy) return;
    setState(() => _busy = true);
    try {
      await action();
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _call(String? phone) async {
    if (phone == null || phone.isEmpty) return;
    final uri = Uri(scheme: 'tel', path: phone);
    if (await canLaunchUrl(uri)) await launchUrl(uri);
  }

  @override
  Widget build(BuildContext context) {
    final order = widget.order;
    final statusColor = _statusColor(order.status);
    final isNew = order.isNew;

    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(AppRadius.lg),
        border: isNew
            ? Border.all(color: AppColors.warning.withOpacity(0.5), width: 1.5)
            : null,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Header
          Padding(
            padding: const EdgeInsets.fromLTRB(14, 14, 14, 0),
            child: Row(
              children: [
                _StatusBadge(
                  status: order.status,
                  label: order.statusLabel,
                  color: statusColor,
                ),
                const Spacer(),
                Text(
                  _formatTime(order.createdAt),
                  style: const TextStyle(
                    fontSize: 11.5,
                    color: AppColors.textTertiary,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
            ),
          ),

          // Reference + Total
          Padding(
            padding: const EdgeInsets.fromLTRB(14, 12, 14, 0),
            child: Row(
              children: [
                Text(
                  order.reference,
                  style: const TextStyle(
                    fontWeight: FontWeight.w900,
                    fontSize: 15,
                  ),
                ),
                const Spacer(),
                Text(
                  '${order.total.toStringAsFixed(2)} DT',
                  style: const TextStyle(
                    fontWeight: FontWeight.w900,
                    fontSize: 16,
                    color: AppColors.orangeDark,
                  ),
                ),
              ],
            ),
          ),

          // Items
          Padding(
            padding: const EdgeInsets.fromLTRB(14, 12, 14, 0),
            child: Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: AppColors.bg,
                borderRadius: BorderRadius.circular(AppRadius.md),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: order.items.take(4).map((it) {
                  return Padding(
                    padding: const EdgeInsets.symmetric(vertical: 2),
                    child: Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 6,
                            vertical: 2,
                          ),
                          decoration: BoxDecoration(
                            color: AppColors.yellow,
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
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            it.name,
                            style: const TextStyle(
                              fontSize: 13,
                              fontWeight: FontWeight.w600,
                            ),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                      ],
                    ),
                  );
                }).toList(),
              ),
            ),
          ),

          // Client
          if (order.customerName != null) ...[
            const SizedBox(height: 10),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 14),
              child: Row(
                children: [
                  const Icon(
                    Icons.person_outline_rounded,
                    size: 16,
                    color: AppColors.textSecondary,
                  ),
                  const SizedBox(width: 6),
                  Expanded(
                    child: Text(
                      order.customerName!,
                      style: const TextStyle(
                        fontWeight: FontWeight.w700,
                        fontSize: 13,
                      ),
                    ),
                  ),
                  if (order.customerPhone != null)
                    IconButton(
                      iconSize: 18,
                      visualDensity: VisualDensity.compact,
                      onPressed: () => _call(order.customerPhone),
                      icon: const Icon(
                        Icons.phone_rounded,
                        color: AppColors.orangeDark,
                      ),
                    ),
                ],
              ),
            ),
          ],

          // Adresse
          if (order.deliveryAddress.isNotEmpty)
            Padding(
              padding: const EdgeInsets.fromLTRB(14, 4, 14, 0),
              child: Row(
                children: [
                  const Icon(
                    Icons.location_on_outlined,
                    size: 14,
                    color: AppColors.textTertiary,
                  ),
                  const SizedBox(width: 6),
                  Expanded(
                    child: Text(
                      order.deliveryAddress,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 12,
                        color: AppColors.textSecondary,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ],
              ),
            ),

          // Courier assigné
          if (order.courierName != null) ...[
            const SizedBox(height: 12),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 14),
              child: Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: AppColors.yellow.withOpacity(0.15),
                  borderRadius: BorderRadius.circular(AppRadius.md),
                ),
                child: Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.all(6),
                      decoration: const BoxDecoration(
                        color: Colors.white,
                        shape: BoxShape.circle,
                      ),
                      child: const Icon(
                        Icons.delivery_dining_rounded,
                        size: 16,
                        color: AppColors.orangeDark,
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            'Livreur',
                            style: TextStyle(
                              fontSize: 10.5,
                              color: AppColors.textTertiary,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          Text(
                            order.courierName!,
                            style: const TextStyle(
                              fontWeight: FontWeight.w800,
                              fontSize: 13,
                            ),
                          ),
                        ],
                      ),
                    ),
                    if (order.courierPhone != null)
                      IconButton(
                        iconSize: 18,
                        visualDensity: VisualDensity.compact,
                        onPressed: () => _call(order.courierPhone),
                        icon: const Icon(
                          Icons.phone_rounded,
                          color: AppColors.orangeDark,
                        ),
                      ),
                  ],
                ),
              ),
            ),
          ],

          // Actions
          if (widget.onMerchantAccept != null) ...[
            Padding(
              padding: const EdgeInsets.all(14),
              child: AppGradientButton(
                label: 'Accepter & Lancer la préparation',
                icon: Icons.play_arrow_rounded,
                height: 50,
                onPressed: _busy
                    ? null
                    : () => _run(widget.onMerchantAccept),
              ),
            ),
          ] else
            const SizedBox(height: 14),
        ],
      ),
    );
  }

  Color _statusColor(String status) {
    switch (status) {
      case 'CREATED':
        return AppColors.warning;
      case 'ASSIGNING_DRIVER':
        return AppColors.purple;
      case 'DRIVER_ACCEPTED':
        return AppColors.info;
      case 'ACCEPTED_BY_RESTAURANT':
        return AppColors.info;
      case 'ARRIVED_AT_STORE':
        return AppColors.orangeDark;
      case 'PICKED_UP':
        return AppColors.orange;
      case 'DELIVERED':
        return AppColors.success;
      case 'CANCELLED':
        return AppColors.danger;
      default:
        return Colors.grey;
    }
  }

  String _formatTime(DateTime dt) {
    final diff = DateTime.now().difference(dt);
    if (diff.inMinutes < 1) return 'À l\'instant';
    if (diff.inMinutes < 60) return 'il y a ${diff.inMinutes} min';
    if (diff.inHours < 24) return 'il y a ${diff.inHours} h';
    return '${dt.day}/${dt.month} ${dt.hour}:${dt.minute.toString().padLeft(2, '0')}';
  }
}

// ---------- Status Badge ----------

class _StatusBadge extends StatelessWidget {
  final String status;
  final String label;
  final Color color;

  const _StatusBadge({
    required this.status,
    required this.label,
    required this.color,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: color.withOpacity(0.12),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 6,
            height: 6,
            decoration: BoxDecoration(
              color: color,
              shape: BoxShape.circle,
            ),
          ),
          const SizedBox(width: 6),
          Text(
            label,
            style: TextStyle(
              color: color,
              fontWeight: FontWeight.w900,
              fontSize: 11.5,
            ),
          ),
        ],
      ),
    );
  }
}

// ---------- Prep Time Sheet ----------

class _PrepTimeSheet extends StatefulWidget {
  const _PrepTimeSheet();

  @override
  State<_PrepTimeSheet> createState() => _PrepTimeSheetState();
}

class _PrepTimeSheetState extends State<_PrepTimeSheet> {
  static const List<int> _presets = [10, 15, 20, 25, 30, 45];
  int _selected = 20;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: const BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      padding: const EdgeInsets.fromLTRB(20, 12, 20, 24),
      child: SafeArea(
        top: false,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Center(
              child: Container(
                width: 40,
                height: 4,
                decoration: BoxDecoration(
                  color: Colors.grey.shade300,
                  borderRadius: BorderRadius.circular(4),
                ),
              ),
            ),
            const SizedBox(height: 20),

            Row(
              children: [
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    gradient: AppColors.brandGradient,
                    borderRadius: BorderRadius.circular(14),
                  ),
                  child: const Icon(
                    Icons.timer_rounded,
                    color: Colors.black,
                    size: 24,
                  ),
                ),
                const SizedBox(width: 14),
                const Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Temps de préparation',
                        style: TextStyle(
                          fontSize: 17,
                          fontWeight: FontWeight.w900,
                        ),
                      ),
                      SizedBox(height: 2),
                      Text(
                        'Combien de minutes pour préparer ?',
                        style: TextStyle(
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
            const SizedBox(height: 20),

            // Presets
            Wrap(
              spacing: 10,
              runSpacing: 10,
              children: _presets.map((m) {
                final selected = _selected == m;
                return GestureDetector(
                  onTap: () => setState(() => _selected = m),
                  child: AnimatedContainer(
                    duration: const Duration(milliseconds: 180),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 16,
                      vertical: 12,
                    ),
                    decoration: BoxDecoration(
                      color: selected ? AppColors.black : AppColors.surface,
                      borderRadius: BorderRadius.circular(AppRadius.md),
                      border: Border.all(
                        color: selected
                            ? AppColors.black
                            : Colors.transparent,
                        width: 1.5,
                      ),
                    ),
                    child: Text(
                      '$m min',
                      style: TextStyle(
                        fontWeight: FontWeight.w900,
                        fontSize: 14,
                        color: selected
                            ? AppColors.yellow
                            : AppColors.textPrimary,
                      ),
                    ),
                  ),
                );
              }).toList(),
            ),

            const SizedBox(height: 24),

            Row(
              children: [
                Expanded(
                  child: SizedBox(
                    height: 50,
                    child: OutlinedButton(
                      onPressed: () => Navigator.pop(context),
                      style: OutlinedButton.styleFrom(
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(AppRadius.md),
                        ),
                      ),
                      child: const Text('Annuler'),
                    ),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  flex: 2,
                  child: AppGradientButton(
                    label: 'Confirmer ($_selected min)',
                    icon: Icons.check_rounded,
                    height: 50,
                    onPressed: () => Navigator.pop(context, _selected),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
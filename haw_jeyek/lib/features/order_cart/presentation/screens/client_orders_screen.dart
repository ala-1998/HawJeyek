import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../../core/theme/app_theme.dart';
import '../../../home_restaurant/data/models/store_model.dart';
import '../../../reviews/presentation/widgets/review_dialog.dart';
import '../../data/models/client_order_summary.dart';
import '../../data/repositories/order_repository.dart';
import '../providers/cart_provider.dart';
import '../providers/client_orders_provider.dart';
import 'checkout_screen.dart';
import 'order_tracking_screen.dart';

class ClientOrdersScreen extends StatefulWidget {
  static const String routeName = '/client/orders';

  const ClientOrdersScreen({super.key});

  @override
  State<ClientOrdersScreen> createState() => _ClientOrdersScreenState();
}

class _ClientOrdersScreenState extends State<ClientOrdersScreen>
    with SingleTickerProviderStateMixin {
  late final TabController _tabController;

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 2, vsync: this);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      context.read<ClientOrdersProvider>().refresh();
    });
  }

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final provider = context.watch<ClientOrdersProvider>();

    return Scaffold(
      backgroundColor: AppColors.bg,
      appBar: AppBar(
        backgroundColor: AppColors.bg,
        title: const Text(
          'Mes commandes',
          style: TextStyle(fontWeight: FontWeight.w900),
        ),
      ),
      body: SafeArea(
        child: Column(
          children: [
            // Tabs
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
                  fontSize: 13.5,
                ),
                unselectedLabelStyle: const TextStyle(
                  fontWeight: FontWeight.w700,
                  fontSize: 13.5,
                ),
                tabs: [
                  Tab(
                    height: 42,
                    text: 'En cours (${provider.activeOrders.length})',
                  ),
                  Tab(
                    height: 42,
                    text: 'Historique (${provider.pastOrders.length})',
                  ),
                ],
              ),
            ),
            const SizedBox(height: 16),

            Expanded(
              child: RefreshIndicator(
                onRefresh: () => context.read<ClientOrdersProvider>().refresh(),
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
                      orders: provider.activeOrders,
                      emptyIcon: Icons.receipt_long_rounded,
                      emptyLabel:
                      'Aucune commande en cours.\nPassez votre première commande !',
                      onTrack: (o) => _openTracking(o),
                      onCall: (p) => _call(p),
                      onReview: null,
                      onCancel: (o) => _cancelOrder(o),   // ✅ AJOUTÉ
                    ),
                    _OrdersList(
                      orders: provider.pastOrders,
                      emptyIcon: Icons.history_rounded,
                      emptyLabel:
                      'Aucune commande dans l\'historique.',
                      onReorder: (o) => _reorder(o),
                      onReview: (o) => _openReview(o),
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

  void _openTracking(ClientOrderSummary order) {
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => OrderTrackingScreen(order: order),
      ),
    );
  }

  Future<void> _openReview(ClientOrderSummary order) async {
    final ok = await ReviewDialog.show(
      context,
      orderId: order.id,
      targetType: 'store',
      targetName: order.storeName ?? 'Restaurant',
      title: 'Notez le restaurant',
    );
    if (ok && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Merci pour votre avis !'),
          backgroundColor: AppColors.success,
        ),
      );
    }
  }

  Future<void> _reorder(ClientOrderSummary order) async {
    final cart = context.read<CartProvider>();

    if (!cart.isEmpty && !cart.isFromStore(order.storeId)) {
      final confirm = await showDialog<bool>(
        context: context,
        builder: (_) => AlertDialog(
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(AppRadius.lg),
          ),
          title: const Text(
            'Panier existant',
            style: TextStyle(fontWeight: FontWeight.w900),
          ),
          content: const Text(
            'Votre panier contient des articles d\'un autre restaurant. Le vider ?',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context, false),
              child: const Text('Annuler'),
            ),
            FilledButton(
              style: FilledButton.styleFrom(
                backgroundColor: AppColors.black,
              ),
              onPressed: () => Navigator.pop(context, true),
              child: const Text('Remplacer'),
            ),
          ],
        ),
      );
      if (confirm != true) return;
      cart.clear();
    }

    try {
      for (final item in order.items) {
        final optionsSum =
        item.selectedOptions.fold<double>(0, (s, o) => s + o.price);
        final basePrice = (item.unitPrice - optionsSum)
            .clamp(0.0, double.infinity)
            .toDouble();   // ✅ .toDouble() ajouté

        final menuItem = MenuItemModel(
          id: item.menuItemId,
          name: item.name,
          description: '',
          price: basePrice,
          image: '',
          category: 'general',
          options: const [],
        );

        final choices = item.selectedOptions
            .map((o) => MenuOptionChoice(name: o.name, price: o.price))
            .toList();

        for (int i = 0; i < item.quantity; i++) {
          cart.addItem(
            storeId: order.storeId,
            storeName: order.storeName ?? 'Restaurant',
            menuItem: menuItem,
            selectedOptions: choices,
          );
        }
      }

      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Panier rechargé !'),
          backgroundColor: AppColors.success,
        ),
      );
      Navigator.of(context).pushNamed(CheckoutScreen.routeName);
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('Erreur : $e'),
          backgroundColor: AppColors.danger,
        ),
      );
    }
  }

  Future<void> _call(String? phone) async {
    if (phone == null || phone.isEmpty) return;
    final uri = Uri(scheme: 'tel', path: phone);
    if (await canLaunchUrl(uri)) await launchUrl(uri);
  }
  Future<void> _cancelOrder(ClientOrderSummary order) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (_) => AlertDialog(
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppRadius.lg),
        ),
        title: const Text(
          'Annuler la commande ?',
          style: TextStyle(fontWeight: FontWeight.w900),
        ),
        content: const Text(
          'La commande sera définitivement annulée.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Non'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: AppColors.danger,
              minimumSize: const Size(100, 44),
            ),
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Oui, annuler'),
          ),
        ],
      ),
    );

    if (confirmed != true || !mounted) return;

    try {
      final repo = OrderRepository();
      await repo.cancelOrder(order.id);
      if (!mounted) return;

      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Commande annulée'),
          backgroundColor: AppColors.success,
        ),
      );

      // Refresh la liste
      await context.read<ClientOrdersProvider>().refresh();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('Erreur : $e'),
          backgroundColor: AppColors.danger,
        ),
      );
    }
  }
}

class _OrdersList extends StatelessWidget {
  final List<ClientOrderSummary> orders;
  final IconData emptyIcon;
  final String emptyLabel;
  final void Function(ClientOrderSummary)? onTrack;
  final void Function(ClientOrderSummary)? onReorder;
  final void Function(ClientOrderSummary)? onReview;
  final void Function(String phone)? onCall;
  final void Function(ClientOrderSummary)? onCancel;   // ✅ AJOUTÉ

  const _OrdersList({
    required this.orders,
    required this.emptyIcon,
    required this.emptyLabel,
    this.onTrack,
    this.onReorder,
    this.onReview,
    this.onCall,
    this.onCancel,                                     // ✅ AJOUTÉ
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
      padding: const EdgeInsets.fromLTRB(20, 4, 20, 120),
      itemCount: orders.length,
      itemBuilder: (_, i) {
        final order = orders[i];
        return Padding(
          padding: const EdgeInsets.only(bottom: 14),
          child: _OrderCard(
            order: order,
            onTrack: onTrack == null ? null : () => onTrack!(order),
            onReorder: onReorder == null ? null : () => onReorder!(order),
            onReview: onReview == null ? null : () => onReview!(order),
            onCall: onCall == null
                ? null
                : () => onCall!(order.courierPhone ?? ''),
            onCancel: onCancel == null ? null : () => onCancel!(order),   // ✅ AJOUTÉ
          ),
        );
      },
    );
  }
}

class _OrderCard extends StatelessWidget {
  final ClientOrderSummary order;
  final VoidCallback? onTrack;
  final VoidCallback? onReorder;
  final VoidCallback? onReview;
  final VoidCallback? onCall;
  final VoidCallback? onCancel;   // ✅ AJOUTÉ

  const _OrderCard({
    required this.order,
    this.onTrack,
    this.onReorder,
    this.onReview,
    this.onCall,
    this.onCancel,                // ✅ AJOUTÉ
  });

  @override
  Widget build(BuildContext context) {
    final statusColor = _statusColor(order.status);
    final isActive = order.isActive;

    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(AppRadius.lg),
        border: isActive
            ? Border.all(color: statusColor.withOpacity(0.3), width: 1.5)
            : null,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Header : badge + time
          Padding(
            padding: const EdgeInsets.fromLTRB(14, 14, 14, 0),
            child: Row(
              children: [
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 10,
                    vertical: 5,
                  ),
                  decoration: BoxDecoration(
                    color: statusColor.withOpacity(0.12),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Container(
                        width: 6,
                        height: 6,
                        decoration: BoxDecoration(
                          color: statusColor,
                          shape: BoxShape.circle,
                        ),
                      ),
                      const SizedBox(width: 6),
                      Text(
                        order.statusLabel,
                        style: TextStyle(
                          color: statusColor,
                          fontWeight: FontWeight.w900,
                          fontSize: 11.5,
                        ),
                      ),
                    ],
                  ),
                ),
                const Spacer(),
                Text(
                  _formatDate(order.createdAt),
                  style: const TextStyle(
                    fontSize: 11.5,
                    color: AppColors.textTertiary,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
            ),
          ),

          // Restaurant info
          Padding(
            padding: const EdgeInsets.fromLTRB(14, 14, 14, 0),
            child: Row(
              children: [
                ClipRRect(
                  borderRadius: BorderRadius.circular(12),
                  child: SizedBox(
                    width: 52,
                    height: 52,
                    child: order.storeImage != null &&
                        order.storeImage!.isNotEmpty
                        ? Image.network(
                      order.storeImage!,
                      fit: BoxFit.cover,
                      errorBuilder: (_, __, ___) => _fallbackImage(),
                    )
                        : _fallbackImage(),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        order.storeName ?? 'Restaurant',
                        style: const TextStyle(
                          fontWeight: FontWeight.w900,
                          fontSize: 15.5,
                        ),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                      const SizedBox(height: 3),
                      Text(
                        'Réf. ${order.reference} • ${order.totalItems} art.',
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppColors.textSecondary,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ],
                  ),
                ),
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

          // Items preview
          if (order.items.isNotEmpty)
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
                  children: order.items.take(2).map((it) {
                    return Padding(
                      padding: const EdgeInsets.symmetric(vertical: 2),
                      child: Row(
                        children: [
                          Text(
                            '${it.quantity}×',
                            style: const TextStyle(
                              fontWeight: FontWeight.w900,
                              color: AppColors.orangeDark,
                              fontSize: 13,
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

          // ETA (si actif)
          if (isActive && order.etaMinutes > 0)
            Padding(
              padding: const EdgeInsets.fromLTRB(14, 10, 14, 0),
              child: Row(
                children: [
                  Icon(
                    Icons.access_time_rounded,
                    size: 16,
                    color: statusColor,
                  ),
                  const SizedBox(width: 6),
                  Text(
                    _etaLabel(order.status, order.etaMinutes),
                    style: TextStyle(
                      fontSize: 12.5,
                      color: statusColor,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ],
              ),
            ),

          // Livreur
          if (order.courierName != null && isActive) ...[
            Padding(
              padding: const EdgeInsets.fromLTRB(14, 12, 14, 0),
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
                        size: 18,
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
                              fontSize: 13.5,
                            ),
                          ),
                        ],
                      ),
                    ),
                    if (order.courierPhone != null &&
                        order.courierPhone!.isNotEmpty &&
                        onCall != null)
                      IconButton(
                        iconSize: 20,
                        visualDensity: VisualDensity.compact,
                        onPressed: onCall,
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
          Padding(
            padding: const EdgeInsets.all(14),
            child: _buildActions(),
          ),
        ],
      ),
    );
  }

  Widget _fallbackImage() {
    return Container(
      color: AppColors.surface,
      child: const Icon(
        Icons.restaurant_rounded,
        color: AppColors.textTertiary,
      ),
    );
  }

  Widget _buildActions() {
    // ✅ Peut annuler : CREATED, ASSIGNING_DRIVER, DRIVER_ACCEPTED, ACCEPTED_BY_RESTAURANT
    final canCancel = order.status == 'CREATED' ||
        order.status == 'ASSIGNING_DRIVER' ||
        order.status == 'DRIVER_ACCEPTED' ||
        order.status == 'ACCEPTED_BY_RESTAURANT';

    if (order.canTrack && onTrack != null) {
      // Si peut annuler → 2 boutons (Suivre + Annuler)
      if (canCancel && onCancel != null) {
        return Column(
          children: [
            AppGradientButton(
              label: 'Suivre ma commande',
              icon: Icons.location_on_rounded,
              height: 50,
              onPressed: onTrack,
            ),
            const SizedBox(height: 8),
            SizedBox(
              width: double.infinity,
              height: 46,
              child: OutlinedButton.icon(
                onPressed: onCancel,
                icon: const Icon(Icons.cancel_outlined, size: 18),
                label: const Text('Annuler la commande'),
                style: OutlinedButton.styleFrom(
                  foregroundColor: AppColors.danger,
                  side: const BorderSide(
                    color: AppColors.danger,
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
          ],
        );
      }

      return AppGradientButton(
        label: 'Suivre ma commande',
        icon: Icons.location_on_rounded,
        height: 50,
        onPressed: onTrack,
      );
    }

    if (order.isDelivered && onReview != null) {
      return Row(
        children: [
          Expanded(
            child: OutlinedButton.icon(
              onPressed: onReorder,
              icon: const Icon(Icons.replay_rounded, size: 18),
              label: const Text('Recommander'),
              style: OutlinedButton.styleFrom(
                minimumSize: const Size.fromHeight(50),
                side: BorderSide(color: Colors.grey.shade300),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(AppRadius.md),
                ),
                foregroundColor: AppColors.textPrimary,
                textStyle: const TextStyle(fontWeight: FontWeight.w800),
              ),
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: FilledButton.icon(
              onPressed: onReview,
              icon: const Icon(Icons.star_rounded, size: 18),
              label: const Text('Noter'),
              style: FilledButton.styleFrom(
                minimumSize: const Size.fromHeight(50),
                backgroundColor: AppColors.black,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(AppRadius.md),
                ),
                textStyle: const TextStyle(fontWeight: FontWeight.w800),
              ),
            ),
          ),
        ],
      );
    }

    if (order.status == 'CREATED') {
      return Container(
        padding: const EdgeInsets.symmetric(vertical: 12),
        decoration: BoxDecoration(
          color: AppColors.warning.withOpacity(0.1),
          borderRadius: BorderRadius.circular(AppRadius.md),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            const SizedBox(
              width: 16,
              height: 16,
              child: CircularProgressIndicator(
                strokeWidth: 2,
                color: AppColors.warning,
              ),
            ),
            const SizedBox(width: 10),
            const Text(
              'En attente de validation...',
              style: TextStyle(
                fontWeight: FontWeight.w800,
                color: AppColors.warning,
                fontSize: 12.5,
              ),
            ),
          ],
        ),
      );
    }

    return const SizedBox.shrink();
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

  String _etaLabel(String status, int eta) {
    if (status == 'CREATED' || status == 'ACCEPTED_BY_RESTAURANT') {
      return 'Prête dans ~$eta min';
    }
    if (status == 'ASSIGNING_DRIVER') {
      return 'En attente d\'un livreur';
    }
    return 'Arrivée dans ~$eta min';
  }

  String _formatDate(DateTime dt) {
    final diff = DateTime.now().difference(dt);
    if (diff.inMinutes < 1) return 'À l\'instant';
    if (diff.inMinutes < 60) return 'il y a ${diff.inMinutes} min';
    if (diff.inHours < 24) return 'il y a ${diff.inHours} h';
    if (diff.inDays < 7) return 'il y a ${diff.inDays} j';
    return '${dt.day}/${dt.month}/${dt.year}';
  }
}
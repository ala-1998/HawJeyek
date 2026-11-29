import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../../core/theme/app_theme.dart';
import '../../../../core/widgets/animated_bottom_nav.dart';
import '../../../../core/widgets/bottom_nav_padding.dart';
import '../../../order_cart/presentation/providers/cart_provider.dart';
import '../../../order_cart/presentation/providers/client_orders_provider.dart';
import '../../../order_cart/presentation/screens/client_orders_screen.dart';
import '../../../on_demand_delivery/presentation/screens/my_on_demand_deliveries_screen.dart';
import '../../../profile/presentation/screens/profile_screen.dart';
import '../../../shops/presentation/screens/shop_list_screen.dart';
import '../../../../l10n/generated/app_localizations.dart';
import 'restaurant_list_screen.dart';

class ClientShellScreen extends StatefulWidget {
  static const String routeName = '/client/home';

  const ClientShellScreen({super.key});

  @override
  State<ClientShellScreen> createState() => _ClientShellScreenState();
}

class _ClientShellScreenState extends State<ClientShellScreen> {
  int _currentIndex = 0;

  final List<Widget> _pages = const [
    RestaurantListScreen(),
    ShopListScreen(),
    ClientOrdersScreen(),
    MyOnDemandDeliveriesScreen(),
    ProfileScreen(),
  ];

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      context.read<ClientOrdersProvider>().refresh();
    });
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final ordersProvider = context.watch<ClientOrdersProvider>();
    final cart = context.watch<CartProvider>();
    final activeCount = ordersProvider.activeOrders.length;

    final navItems = [
      NavItem(
        icon: Icons.restaurant_outlined,
        activeIcon: Icons.restaurant_rounded,
        label: l10n.navRestaurants,
      ),
      NavItem(
        icon: Icons.store_outlined,
        activeIcon: Icons.store_rounded,
        label: l10n.navShops,
      ),
      NavItem(
        icon: Icons.receipt_long_outlined,
        activeIcon: Icons.receipt_long_rounded,
        label: l10n.navOrders,
        badgeCount: activeCount,
      ),
      NavItem(
        icon: Icons.local_shipping_outlined,
        activeIcon: Icons.local_shipping_rounded,
        label: l10n.navOnDemand,
      ),
      NavItem(
        icon: Icons.person_outline_rounded,
        activeIcon: Icons.person_rounded,
        label: l10n.navProfile,
      ),
    ];

    // FAB panier sur Restos + Boutiques
    final showCartFab =
        (_currentIndex == 0 || _currentIndex == 1) && cart.itemCount > 0;

    final safeBottom = MediaQuery.of(context).padding.bottom;
    final navBottomMargin = safeBottom > 0 ? safeBottom + 8 : 20;
    final navBarTotal = animatedBottomNavContentHeight + navBottomMargin;
    final fabBottom = navBarTotal + 12;

    return Scaffold(
      backgroundColor: AppColors.bg,
      extendBody: true,
      body: Stack(
        children: [
          BottomNavAwarePadding(
            child: IndexedStack(index: _currentIndex, children: _pages),
          ),
          if (showCartFab)
            Positioned(
              left: 16,
              right: 16,
              bottom: fabBottom,
              child: _CartFab(
                count: cart.itemCount,
                total: cart.total,
                onTap: () => Navigator.of(context).pushNamed('/checkout'),
              ),
            ),
        ],
      ),
      bottomNavigationBar: AnimatedBottomNav(
        currentIndex: _currentIndex,
        onTap: (i) => setState(() => _currentIndex = i),
        items: navItems,
        accentColor: AppColors.orangeDark,
      ),
    );
  }
}

// ---------- Cart FAB (déjà existant, garde la même classe) ----------
class _CartFab extends StatefulWidget {
  final int count;
  final double total;
  final VoidCallback onTap;

  const _CartFab({
    required this.count,
    required this.total,
    required this.onTap,
  });

  @override
  State<_CartFab> createState() => _CartFabState();
}

class _CartFabState extends State<_CartFab>
    with SingleTickerProviderStateMixin {
  late final AnimationController _pulse;

  @override
  void initState() {
    super.initState();
    _pulse = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 400),
    );
  }

  @override
  void didUpdateWidget(covariant _CartFab oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.count > oldWidget.count) {
      _pulse.forward(from: 0).then((_) => _pulse.reverse());
    }
  }

  @override
  void dispose() {
    _pulse.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    return AnimatedBuilder(
      animation: _pulse,
      builder: (context, child) {
        final s = 1.0 + (_pulse.value * 0.06);
        return Transform.scale(scale: s, child: child);
      },
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          onTap: widget.onTap,
          borderRadius: BorderRadius.circular(20),
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
            decoration: BoxDecoration(
              color: AppColors.black,
              borderRadius: BorderRadius.circular(20),
              boxShadow: [
                BoxShadow(
                  color: Colors.black.withValues(alpha: 0.3),
                  blurRadius: 24,
                  offset: const Offset(0, 10),
                ),
              ],
            ),
            child: Row(
              children: [
                Stack(
                  clipBehavior: Clip.none,
                  children: [
                    Container(
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        gradient: AppColors.brandGradient,
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: const Icon(
                        Icons.shopping_cart_rounded,
                        color: Colors.black,
                        size: 22,
                      ),
                    ),
                    Positioned(
                      right: -6,
                      top: -6,
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 6,
                          vertical: 2,
                        ),
                        constraints: const BoxConstraints(minWidth: 20),
                        decoration: BoxDecoration(
                          color: AppColors.danger,
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(color: Colors.white, width: 1.5),
                        ),
                        child: Text(
                          widget.count > 99 ? '99+' : '${widget.count}',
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
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        l10n.viewCart,
                        style: TextStyle(
                          color: Colors.white,
                          fontWeight: FontWeight.w900,
                          fontSize: 15,
                        ),
                      ),
                      SizedBox(height: 2),
                      Text(
                        l10n.validateOrder,
                        style: TextStyle(
                          color: AppColors.yellow,
                          fontWeight: FontWeight.w700,
                          fontSize: 11.5,
                        ),
                      ),
                    ],
                  ),
                ),
                Column(
                  crossAxisAlignment: CrossAxisAlignment.end,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      '${widget.total.toStringAsFixed(2)} DT',
                      style: const TextStyle(
                        color: AppColors.yellow,
                        fontWeight: FontWeight.w900,
                        fontSize: 16,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Container(
                      padding: const EdgeInsets.all(6),
                      decoration: BoxDecoration(
                        color: AppColors.yellow,
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: const Icon(
                        Icons.arrow_forward_rounded,
                        color: Colors.black,
                        size: 16,
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

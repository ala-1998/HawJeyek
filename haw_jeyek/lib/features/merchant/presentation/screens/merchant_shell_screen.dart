import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../../core/theme/app_theme.dart';
import '../../../../core/widgets/animated_bottom_nav.dart';
import '../../../../core/widgets/bottom_nav_padding.dart';
import '../../../profile/presentation/screens/profile_screen.dart';
import '../providers/merchant_provider.dart';
import 'merchant_home_screen.dart';
import 'merchant_menu_screen.dart';
import 'merchant_stats_screen.dart';

class MerchantShellScreen extends StatefulWidget {
  const MerchantShellScreen({super.key});

  @override
  State<MerchantShellScreen> createState() => _MerchantShellScreenState();
}

class _MerchantShellScreenState extends State<MerchantShellScreen> {
  int _currentIndex = 0;

  @override
  Widget build(BuildContext context) {
    final provider = context.watch<MerchantProvider>();
    final store = provider.stores.isEmpty ? null : provider.stores.first;
    final confirmationCount = provider.orders
        .where((order) => order.needsPrepConfirmation)
        .length;

    final pages = <Widget>[
      const MerchantHomeScreen(),
      if (store == null)
        const _NoStorePage()
      else
        MerchantMenuScreen(
          key: ValueKey(store.id),
          storeId: store.id,
          storeName: store.name,
          embedded: true,
        ),
      const MerchantStatsScreen(embedded: true),
      const ProfileScreen(),
    ];

    final navItems = [
      NavItem(
        icon: Icons.receipt_long_outlined,
        activeIcon: Icons.receipt_long_rounded,
        label: 'Commandes',
        badgeCount: confirmationCount,
      ),
      const NavItem(
        icon: Icons.restaurant_menu_outlined,
        activeIcon: Icons.restaurant_menu_rounded,
        label: 'Menu',
      ),
      const NavItem(
        icon: Icons.bar_chart_outlined,
        activeIcon: Icons.bar_chart_rounded,
        label: 'Stats',
      ),
      const NavItem(
        icon: Icons.person_outline_rounded,
        activeIcon: Icons.person_rounded,
        label: 'Profil',
      ),
    ];

    return Scaffold(
      backgroundColor: AppColors.bg,
      extendBody: true,
      body: BottomNavAwarePadding(
        child: IndexedStack(index: _currentIndex, children: pages),
      ),
      bottomNavigationBar: AnimatedBottomNav(
        currentIndex: _currentIndex,
        onTap: (index) => setState(() => _currentIndex = index),
        items: navItems,
        accentColor: AppColors.orangeDark,
      ),
    );
  }
}

class _NoStorePage extends StatelessWidget {
  const _NoStorePage();

  @override
  Widget build(BuildContext context) {
    final loading = context.watch<MerchantProvider>().loading;
    return Scaffold(
      backgroundColor: AppColors.bg,
      appBar: AppBar(
        backgroundColor: AppColors.bg,
        automaticallyImplyLeading: false,
        title: const Text(
          'Menu',
          style: TextStyle(fontWeight: FontWeight.w900),
        ),
      ),
      body: Center(
        child: loading
            ? const CircularProgressIndicator(color: AppColors.orangeDark)
            : const Padding(
                padding: EdgeInsets.all(AppSpacing.xl),
                child: Text(
                  'Aucun commerce disponible pour gérer le menu.',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    color: AppColors.textSecondary,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
      ),
    );
  }
}

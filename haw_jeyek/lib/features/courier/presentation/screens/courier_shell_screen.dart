import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../../core/theme/app_theme.dart';
import '../../../../core/widgets/animated_bottom_nav.dart';
import '../../../profile/presentation/screens/profile_screen.dart';
import '../providers/courier_provider.dart';
import 'courier_dashboard_screen.dart';
import 'courier_history_screen.dart';

class CourierShellScreen extends StatefulWidget {
  static const String routeName = '/courier/home';

  const CourierShellScreen({super.key});

  @override
  State<CourierShellScreen> createState() => _CourierShellScreenState();
}

class _CourierShellScreenState extends State<CourierShellScreen> {
  int _currentIndex = 0;

  // Les 3 pages (IndexedStack garde leur état en mémoire)
  final List<Widget> _pages = const [
    CourierDashboardScreen(),
    CourierHistoryScreen(),
    ProfileScreen(),
  ];

  static const List<NavItem> _navItems = [
    NavItem(
      icon: Icons.dashboard_outlined,
      activeIcon: Icons.dashboard_rounded,
      label: 'Dashboard',
    ),
    NavItem(
      icon: Icons.history_rounded,
      activeIcon: Icons.history_rounded,
      label: 'Historique',
    ),
    NavItem(
      icon: Icons.person_outline_rounded,
      activeIcon: Icons.person_rounded,
      label: 'Profil',
    ),
  ];

  @override
  void initState() {
    super.initState();
    // Charge les stats du courier au démarrage
    WidgetsBinding.instance.addPostFrameCallback((_) {
      context.read<CourierProvider>().refresh();
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.bg,
      extendBody: true, // Permet au body de passer sous la nav bar
      body: IndexedStack(
        index: _currentIndex,
        children: _pages,
      ),
      bottomNavigationBar: AnimatedBottomNav(
        currentIndex: _currentIndex,
        onTap: (i) => setState(() => _currentIndex = i),
        items: _navItems,
        accentColor: AppColors.orangeDark,
      ),
    );
  }
}
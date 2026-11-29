import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../../core/network/socket_service.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/widgets/animated_bottom_nav.dart';
import '../../../../core/widgets/bottom_nav_padding.dart';
import '../../on_demand/data/repositories/courier_on_demand_repository.dart';
import '../../on_demand/presentation/screens/available_on_demand_screen.dart';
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
  int _availableRequestCount = 0;
  bool _isLoadingCount = false;
  bool _canReceiveRequests = false;
  String? _lastPendingRestaurantOrderId;
  late final CourierProvider _courierProvider;
  late final StreamSubscription<Map<String, dynamic>> _newRequestSubscription;
  late final StreamSubscription<Map<String, dynamic>>
  _offerAcceptedSubscription;
  late final StreamSubscription<Map<String, dynamic>>
  _offerRejectedSubscription;
  Timer? _countPollingTimer;

  List<Widget> get _pages => [
    CourierDashboardScreen(showPendingOfferDialog: _currentIndex == 0),
    const AvailableOnDemandScreen(),
    const CourierHistoryScreen(),
    const ProfileScreen(),
  ];

  @override
  void initState() {
    super.initState();
    _courierProvider = context.read<CourierProvider>();
    _canReceiveRequests =
        _courierProvider.stats.isAvailable &&
        _courierProvider.stats.currentOrderId == null;
    _lastPendingRestaurantOrderId = _courierProvider.pendingOffer?.orderId;
    _courierProvider.addListener(_onCourierStateChanged);
    final socket = SocketService.instance;
    _newRequestSubscription = socket.onDemandNewStream.listen((_) {
      _refreshAvailableCount();
    });
    _offerAcceptedSubscription = socket.onDemandOfferAcceptedStream.listen((_) {
      _courierProvider.refresh();
      _refreshAvailableCount();
    });
    _offerRejectedSubscription = socket.onDemandOfferRejectedStream.listen((_) {
      _refreshAvailableCount();
    });
    _countPollingTimer = Timer.periodic(
      const Duration(seconds: 30),
      (_) => _refreshAvailableCount(),
    );
    // Charge les stats du courier au démarrage
    WidgetsBinding.instance.addPostFrameCallback((_) {
      context.read<CourierProvider>().refresh();
      _refreshAvailableCount();
    });
  }

  @override
  void dispose() {
    _courierProvider.removeListener(_onCourierStateChanged);
    _newRequestSubscription.cancel();
    _offerAcceptedSubscription.cancel();
    _offerRejectedSubscription.cancel();
    _countPollingTimer?.cancel();
    super.dispose();
  }

  void _onCourierStateChanged() {
    final canReceive =
        _courierProvider.stats.isAvailable &&
        _courierProvider.stats.currentOrderId == null;
    final pendingOrderId = _courierProvider.pendingOffer?.orderId;
    final availabilityChanged = canReceive != _canReceiveRequests;
    final pendingOfferChanged = pendingOrderId != _lastPendingRestaurantOrderId;
    if (!availabilityChanged && !pendingOfferChanged) return;
    _canReceiveRequests = canReceive;
    _lastPendingRestaurantOrderId = pendingOrderId;
    if (mounted) setState(() {});
    _refreshAvailableCount();
  }

  Future<void> _refreshAvailableCount() async {
    if (!mounted || _isLoadingCount) return;
    final canReceive =
        _courierProvider.stats.isAvailable &&
        _courierProvider.stats.currentOrderId == null;
    if (!canReceive) {
      if (_availableRequestCount != 0) {
        setState(() => _availableRequestCount = 0);
      }
      return;
    }

    _isLoadingCount = true;
    try {
      final requests = await CourierOnDemandRepository().fetchAvailable();
      if (mounted) {
        final stillAvailable =
            _courierProvider.stats.isAvailable &&
            _courierProvider.stats.currentOrderId == null;
        setState(
          () => _availableRequestCount = stillAvailable
              ? requests.length +
                    (_courierProvider.pendingOffer == null ? 0 : 1)
              : 0,
        );
      }
    } catch (error) {
      debugPrint('[Courier] Available on-demand requests: $error');
    } finally {
      _isLoadingCount = false;
    }
  }

  @override
  Widget build(BuildContext context) {
    final navItems = [
      const NavItem(
        icon: Icons.dashboard_outlined,
        activeIcon: Icons.dashboard_rounded,
        label: 'Dashboard',
      ),
      NavItem(
        icon: Icons.local_shipping_outlined,
        activeIcon: Icons.local_shipping_rounded,
        label: 'Demandes',
        badgeCount: _availableRequestCount,
      ),
      const NavItem(
        icon: Icons.history_rounded,
        activeIcon: Icons.history_rounded,
        label: 'Historique',
      ),
      const NavItem(
        icon: Icons.person_outline_rounded,
        activeIcon: Icons.person_rounded,
        label: 'Profil',
      ),
    ];

    return Scaffold(
      backgroundColor: AppColors.bg,
      extendBody: true, // Permet au body de passer sous la nav bar
      body: BottomNavAwarePadding(
        child: IndexedStack(index: _currentIndex, children: _pages),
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

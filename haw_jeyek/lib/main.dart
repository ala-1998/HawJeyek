import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import 'core/providers/locale_provider.dart';
import 'core/network/api_service.dart';
import 'core/network/socket_service.dart';
import 'core/theme/app_theme.dart';
import 'features/auth/presentation/providers/auth_provider.dart';
import 'features/auth/presentation/screens/login_screen.dart';
import 'features/auth/presentation/screens/register_screen.dart';
import 'features/auth/presentation/screens/splash_screen.dart';
import 'features/courier/presentation/providers/courier_provider.dart';
import 'features/courier/presentation/screens/courier_shell_screen.dart';
import 'features/home_restaurant/presentation/screens/client_shell_screen.dart';
import 'features/merchant/presentation/providers/merchant_menu_provider.dart';
import 'features/merchant/presentation/providers/merchant_provider.dart';
import 'features/merchant/presentation/screens/merchant_home_screen.dart';
import 'features/merchant/presentation/screens/merchant_shell_screen.dart';
import 'features/order_cart/presentation/providers/cart_provider.dart';
import 'features/order_cart/presentation/providers/client_orders_provider.dart';
import 'features/order_cart/presentation/screens/checkout_screen.dart';
import 'features/profile/presentation/screens/profile_screen.dart';
import 'l10n/generated/app_localizations.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final localeProvider = LocaleProvider();
  await localeProvider.loadSavedLocale();
  runApp(HawJeyekApp(localeProvider: localeProvider));
}

class HawJeyekApp extends StatefulWidget {
  final LocaleProvider localeProvider;

  const HawJeyekApp({super.key, required this.localeProvider});

  @override
  State<HawJeyekApp> createState() => _HawJeyekAppState();
}

class _HawJeyekAppState extends State<HawJeyekApp> {
  @override
  void initState() {
    super.initState();
    _connectSocket();
  }

  Future<void> _connectSocket() async {
    final token = await ApiService().getToken();
    if (token != null && token.isNotEmpty) {
      await SocketService.instance.connect(token: token);
    }
  }

  @override
  void dispose() {
    SocketService.instance.dispose();
    widget.localeProvider.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return MultiProvider(
      providers: [
        ChangeNotifierProvider<LocaleProvider>.value(
          value: widget.localeProvider,
        ),
        ChangeNotifierProvider(create: (_) => AuthProvider()),
        ChangeNotifierProvider(create: (_) => CartProvider()),
        ChangeNotifierProvider(create: (_) => ClientOrdersProvider()),
        ChangeNotifierProvider(create: (_) => MerchantProvider()),
        ChangeNotifierProvider(create: (_) => MerchantMenuProvider()),
        ChangeNotifierProvider(create: (_) => CourierProvider()),
      ],
      child: Consumer<LocaleProvider>(
        builder: (context, localeProvider, _) => MaterialApp(
          title: 'HawJeyek',
          debugShowCheckedModeBanner: false,
          theme: AppTheme.light,
          locale: localeProvider.locale,
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          initialRoute: SplashScreen.routeName,
          routes: {
            SplashScreen.routeName: (_) => const SplashScreen(),
            LoginScreen.routeName: (_) => const LoginScreen(),
            RegisterScreen.routeName: (_) => const RegisterScreen(),
            ClientShellScreen.routeName: (_) => const ClientShellScreen(),
            CheckoutScreen.routeName: (_) => const CheckoutScreen(),
            MerchantHomeScreen.routeName: (_) => const MerchantShellScreen(),
            '/courier/home': (_) => const CourierShellScreen(),
            ProfileScreen.routeName: (_) => const ProfileScreen(),
          },
        ),
      ),
    );
  }
}

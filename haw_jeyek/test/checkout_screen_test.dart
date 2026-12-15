import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:haw_jeyek/features/home_restaurant/data/models/store_model.dart';
import 'package:haw_jeyek/features/order_cart/presentation/providers/cart_provider.dart';
import 'package:haw_jeyek/features/order_cart/presentation/screens/checkout_screen.dart';
import 'package:haw_jeyek/l10n/generated/app_localizations.dart';
import 'package:provider/provider.dart';

void main() {
  testWidgets('checkout displays payment options for a non-empty cart', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(360, 640);
    tester.view.devicePixelRatio = 1;
    addTearDown(() {
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });

    final cart = CartProvider()
      ..addItem(
        storeId: 'store-1',
        storeName: 'Restaurant test',
        menuItem: const MenuItemModel(
          id: 'item-1',
          name: 'Plat test',
          description: '',
          price: 12,
          image: '',
          category: 'test',
          options: [],
        ),
        selectedOptions: const [],
      );

    await tester.pumpWidget(
      ChangeNotifierProvider<CartProvider>.value(
        value: cart,
        child: MaterialApp(
          locale: const Locale('fr'),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: const CheckoutScreen(),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Mode de paiement'), findsOneWidget);
    expect(find.text('Espèces'), findsOneWidget);
    expect(find.text('Carte'), findsOneWidget);
    expect(find.text('Wallet'), findsOneWidget);

    final viewport = tester.getRect(find.byType(ListView));
    final paymentRect = tester.getRect(find.text('Espèces'));
    final addressTitleRect = tester.getRect(find.text('Adresse de livraison'));
    final addressFieldRect = tester.getRect(find.byType(TextFormField).first);
    final confirmRect = tester.getRect(find.text('Confirmer'));

    for (final rect in [
      tester.getRect(find.text('Mode de paiement')),
      paymentRect,
      addressTitleRect,
      addressFieldRect,
      confirmRect,
    ]) {
      expect(viewport.contains(rect.topLeft), isTrue);
      expect(viewport.contains(rect.bottomRight), isTrue);
    }

    expect(paymentRect.bottom, lessThan(addressTitleRect.top));
    expect(addressTitleRect.bottom, lessThan(addressFieldRect.top));
    expect(addressFieldRect.bottom, lessThan(confirmRect.top));
  });
}

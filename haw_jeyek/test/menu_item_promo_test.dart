import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:haw_jeyek/features/home_restaurant/data/models/store_model.dart';
import 'package:haw_jeyek/features/home_restaurant/data/models/promotion_model.dart';
import 'package:haw_jeyek/features/home_restaurant/presentation/screens/restaurant_detail_screen.dart';

void main() {
  test('MenuItemModel reads active promo data', () {
    final item = MenuItemModel.fromJson({
      'id': 'pizza-margherita',
      'name': 'Pizza Margherita',
      'price': 10,
      'promo': {'price': 8, 'isActive': true},
    });

    expect(item.hasActivePromo, isTrue);
    expect(item.promo!.price, 8);
  });

  test('promo flag without a valid promo price is ignored', () {
    final item = MenuItemModel.fromJson({
      'id': 'pizza-margherita',
      'name': 'Pizza Margherita',
      'price': 10,
      'promo': true,
    });

    expect(item.hasActivePromo, isFalse);
  });

  test(
    'active store promotion applies its discount to the named menu item',
    () {
      final item = MenuItemModel.fromJson({
        'id': 'pizza-margherita',
        'name': 'Pizza Margherita',
        'price': 10,
      });
      final promotion = PromotionModel(
        id: 'promo-1',
        storeId: 'store-1',
        storeName: 'Pizza Test',
        title: 'Pizza Margherita -20%',
        subtitle: 'Promotion sur la Pizza Margherita',
        imageUrl: '',
        discountLabel: '20%',
        startsAt: DateTime.now().subtract(const Duration(minutes: 1)),
        endsAt: DateTime.now().add(const Duration(days: 1)),
      );

      final promotedMenu = applyPromotionsToMenu([item], [promotion]);

      expect(promotedMenu.single.hasActivePromo, isTrue);
      expect(promotedMenu.single.promo!.price, 8);
    },
  );

  testWidgets('menu item promo shows reduced and struck-through prices', (
    tester,
  ) async {
    final item = const MenuItemModel(
      id: 'pizza-margherita',
      name: 'Pizza Margherita',
      description: '',
      price: 10,
      image: '',
      category: 'Plats principaux',
      options: [],
      promo: MenuItemPromo(price: 8, isActive: true),
    );

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(body: MenuItemPrice(item: item)),
      ),
    );

    expect(find.text('8.00 DT'), findsOneWidget);
    expect(find.text('10.00 DT'), findsOneWidget);
    final oldPrice = tester.widget<Text>(find.text('10.00 DT'));
    expect(oldPrice.style!.decoration, TextDecoration.lineThrough);
  });

  test('inactive and invalid promo prices do not count as active', () {
    final inactive = const MenuItemModel(
      id: 'pizza',
      name: 'Pizza',
      description: '',
      price: 10,
      image: '',
      category: 'test',
      options: [],
      promo: MenuItemPromo(price: 8, isActive: false),
    );
    final notDiscounted = inactive.withPromo(
      const MenuItemPromo(price: 10, isActive: true),
    );

    expect(inactive.hasActivePromo, isFalse);
    expect(notDiscounted.hasActivePromo, isFalse);

    final disabledPromotion = PromotionModel.fromJson({
      'id': 'promo-disabled',
      'storeId': 'store-1',
      'title': 'Pizza Margherita -20%',
      'discountLabel': '20%',
      'isActive': false,
    });
    expect(disabledPromotion.isActive, isFalse);
  });
}

import 'package:flutter/foundation.dart';
import '../../../home_restaurant/data/models/store_model.dart';

class CartItem {
  final String id;
  final MenuItemModel menuItem;
  final List<MenuOptionChoice> selectedOptions;
  final int quantity;

  const CartItem({
    required this.id,
    required this.menuItem,
    required this.selectedOptions,
    required this.quantity,
  });

  double get unitPrice =>
      menuItem.price +
          selectedOptions.fold<double>(0, (s, o) => s + o.price);

  double get totalPrice => unitPrice * quantity;

  CartItem copyWith({int? quantity}) => CartItem(
    id: id,
    menuItem: menuItem,
    selectedOptions: selectedOptions,
    quantity: quantity ?? this.quantity,
  );

  Map<String, dynamic> toOrderPayload() => {
    'menuItemId': menuItem.id,
    'quantity': quantity,
    'selectedOptions': selectedOptions
        .map((o) => {'name': o.name, 'price': o.price})
        .toList(),
  };
}

class CartProvider extends ChangeNotifier {
  final List<CartItem> _items = [];
  String? _storeId;
  String? _storeName;

  List<CartItem> get items => List.unmodifiable(_items);
  String? get storeId => _storeId;
  String? get storeName => _storeName;

  bool get isEmpty => _items.isEmpty;
  int get itemCount => _items.fold(0, (s, i) => s + i.quantity);

  double get subtotal =>
      _items.fold<double>(0, (s, i) => s + i.totalPrice);

  double get deliveryFee {
    if (_items.isEmpty) return 0;
    return 2.5;
  }

  double get total => subtotal + deliveryFee;

  bool isFromStore(String id) => _storeId == null || _storeId == id;

  void addItem({
    required String storeId,
    required String storeName,
    required MenuItemModel menuItem,
    required List<MenuOptionChoice> selectedOptions,
  }) {
    if (_storeId != null && _storeId != storeId) {
      throw StateError(
        'Le panier contient déjà des articles d\'un autre restaurant.',
      );
    }

    _storeId = storeId;
    _storeName = storeName;

    final signature = _signature(menuItem.id, selectedOptions);
    final existingIndex = _items.indexWhere(
          (i) => _signature(i.menuItem.id, i.selectedOptions) == signature,
    );

    if (existingIndex >= 0) {
      final existing = _items[existingIndex];
      _items[existingIndex] = existing.copyWith(
        quantity: existing.quantity + 1,
      );
    } else {
      _items.add(
        CartItem(
          id: '${menuItem.id}-${DateTime.now().microsecondsSinceEpoch}',
          menuItem: menuItem,
          selectedOptions: selectedOptions,
          quantity: 1,
        ),
      );
    }
    notifyListeners();
  }

  void updateQuantity(String itemId, int quantity) {
    final index = _items.indexWhere((i) => i.id == itemId);
    if (index < 0) return;
    if (quantity <= 0) {
      _items.removeAt(index);
    } else {
      _items[index] = _items[index].copyWith(quantity: quantity);
    }
    if (_items.isEmpty) {
      _storeId = null;
      _storeName = null;
    }
    notifyListeners();
  }

  void removeItem(String itemId) {
    _items.removeWhere((i) => i.id == itemId);
    if (_items.isEmpty) {
      _storeId = null;
      _storeName = null;
    }
    notifyListeners();
  }

  void clear() {
    _items.clear();
    _storeId = null;
    _storeName = null;
    notifyListeners();
  }

  List<Map<String, dynamic>> toOrderPayload() =>
      _items.map((i) => i.toOrderPayload()).toList();

  String _signature(String menuItemId, List<MenuOptionChoice> options) {
    final sorted = options.map((o) => o.name).toList()..sort();
    return '$menuItemId|${sorted.join(',')}';
  }
}
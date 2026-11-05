import 'package:flutter/foundation.dart';

import '../../data/models/merchant_menu_item_model.dart';
import '../../data/repositories/merchant_menu_repository.dart';

class MerchantMenuProvider extends ChangeNotifier {
  final MerchantMenuRepository _repository = MerchantMenuRepository();

  List<MerchantMenuItemModel> _items = const [];
  String? _storeId;
  bool _loading = false;
  bool _saving = false;
  String? _error;
  bool _disposed = false;

  List<MerchantMenuItemModel> get items => _items;
  bool get loading => _loading;
  bool get saving => _saving;
  String? get error => _error;
  String? get storeId => _storeId;

  Map<String, List<MerchantMenuItemModel>> get grouped {
    final map = <String, List<MerchantMenuItemModel>>{};
    for (final item in _items) {
      map.putIfAbsent(item.category, () => []).add(item);
    }
    return map;
  }

  // ---------- Load ----------

  Future<void> load(String storeId) async {
    _storeId = storeId;
    _loading = true;
    _error = null;
    notifyListeners();

    try {
      _items = await _repository.fetchStoreItems(storeId);
    } catch (e) {
      _error = e.toString();
    } finally {
      _loading = false;
      if (!_disposed) notifyListeners();
    }
  }

  Future<void> refresh() async {
    if (_storeId == null) return;
    await load(_storeId!);
  }

  void clearError() {
    if (_error == null) return;
    _error = null;
    notifyListeners();
  }

  // ---------- Create ----------

  Future<bool> createItem({
    required String name,
    required String description,
    required double price,
    required String image,
    required String category,
    required bool isAvailable,
    required List<Map<String, dynamic>> options,

  }) async {
    if (_storeId == null) return false;
    _saving = true;
    _error = null;
    notifyListeners();

    try {
      final item = await _repository.createItem(
        storeId: _storeId!,
        name: name,
        description: description,
        price: price,
        image: image,
        category: category,
        isAvailable: isAvailable,
        options: options,
      );
      _items = [..._items, item];
      _saving = false;
      notifyListeners();
      return true;
    } catch (e) {
      _error = e.toString();
      _saving = false;
      notifyListeners();
      return false;
    }
  }

  // ---------- Update ----------

  Future<bool> updateItem({
    required String id,
    required String name,
    required String description,
    required double price,
    required String image,
    required String category,
    required bool isAvailable,
    required List<Map<String, dynamic>> options,

  }) async {
    _saving = true;
    _error = null;
    notifyListeners();

    try {
      final updated = await _repository.updateItem(
        id: id,
        name: name,
        description: description,
        price: price,
        image: image,
        category: category,
        isAvailable: isAvailable,
        options: options,
      );
      _items = _items.map((it) => it.id == id ? updated : it).toList();
      _saving = false;
      notifyListeners();
      return true;
    } catch (e) {
      _error = e.toString();
      _saving = false;
      notifyListeners();
      return false;
    }
  }

  // ---------- Delete ----------

  Future<bool> deleteItem(String id) async {
    try {
      await _repository.deleteItem(id);
      _items = _items.where((it) => it.id != id).toList();
      notifyListeners();
      return true;
    } catch (e) {
      _error = e.toString();
      notifyListeners();
      return false;
    }
  }

  // ---------- Toggle availability ----------

  Future<bool> toggleAvailability(String id, bool value) async {
    final previous = _items;
    _items = _items
        .map((it) => it.id == id ? it.copyWith(isAvailable: value) : it)
        .toList();
    notifyListeners();

    try {
      await _repository.toggleAvailability(id, value);
      return true;
    } catch (e) {
      _items = previous;
      _error = e.toString();
      notifyListeners();
      return false;
    }
  }

  @override
  void dispose() {
    _disposed = true;
    super.dispose();
  }
}
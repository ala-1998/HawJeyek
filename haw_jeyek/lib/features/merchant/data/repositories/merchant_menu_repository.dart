import '../../../../core/network/api_service.dart';
import '../models/merchant_menu_item_model.dart';

class MerchantMenuRepository {
  final ApiService _api = ApiService();

  Future<List<MerchantMenuItemModel>> fetchStoreItems(String storeId) async {
    final response = await _api.dio.get('/menu/store/$storeId');
    final list = (response.data['data'] as List?) ?? const [];
    return list
        .map((e) =>
        MerchantMenuItemModel.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<MerchantMenuItemModel> createItem({
    required String storeId,
    required String name,
    required String description,
    required double price,
    required String image,
    required String category,
    required bool isAvailable,
    required List<Map<String, dynamic>> options,
  }) async {
    final response = await _api.dio.post(
      '/menu',
      data: {
        'storeId': storeId,
        'name': name,
        'description': description,
        'price': price,
        'image': image,
        'category': category,
        'isAvailable': isAvailable,
        'options': options,
      },
    );
    return MerchantMenuItemModel.fromJson(
      response.data['data'] as Map<String, dynamic>,
    );
  }

  Future<MerchantMenuItemModel> updateItem({
    required String id,
    required String name,
    required String description,
    required double price,
    required String image,
    required String category,
    required bool isAvailable,
    required List<Map<String, dynamic>> options,
  }) async {
    final response = await _api.dio.put(
      '/menu/$id',
      data: {
        'name': name,
        'description': description,
        'price': price,
        'image': image,
        'category': category,
        'isAvailable': isAvailable,
        'options': options,
      },
    );
    return MerchantMenuItemModel.fromJson(
      response.data['data'] as Map<String, dynamic>,
    );
  }

  Future<void> deleteItem(String id) async {
    await _api.dio.delete('/menu/$id');
  }

  Future<void> toggleAvailability(String id, bool isAvailable) async {
    await _api.dio.patch(
      '/menu/$id/availability',
      data: {'isAvailable': isAvailable},
    );
  }
}
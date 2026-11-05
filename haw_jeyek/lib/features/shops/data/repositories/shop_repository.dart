import '../../../../core/network/api_service.dart';
import '../../../home_restaurant/data/models/store_model.dart';

class ShopRepository {
  final ApiService _api = ApiService();

  Future<List<StoreModel>> fetchShopsByType({
    String? type,
    String? search,
  }) async {
    final response = await _api.dio.get(
      '/shops',
      queryParameters: {
        if (type != null && type != 'all') 'type': type,
        if (search != null && search.isNotEmpty) 'search': search,
      },
    );

    final list = (response.data['data'] as List?) ?? const [];
    return list
        .map((e) => StoreModel.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<({StoreModel store, List<MenuItemModel> menu})> fetchShopMenu(
      String shopId,
      ) async {
    final response = await _api.dio.get('/shops/$shopId/menu');
    final data = response.data['data'] as Map<String, dynamic>;
    final store = StoreModel.fromJson(data['store'] as Map<String, dynamic>);
    final menu = ((data['menu'] as List?) ?? const [])
        .map((e) => MenuItemModel.fromJson(e as Map<String, dynamic>))
        .toList();
    return (store: store, menu: menu);
  }
}
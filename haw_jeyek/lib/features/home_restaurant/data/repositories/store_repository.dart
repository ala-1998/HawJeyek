import 'package:dio/dio.dart';
import '../../../../core/network/api_service.dart';
import '../models/store_model.dart';

class StoreRepository {
  final ApiService _api = ApiService();

  Future<List<StoreModel>> fetchNearbyStores({
    double? lat,
    double? lng,
    double radius = 5000,
    String? category,
    String? search,
  }) async {
    final response = await _api.dio.get(
      '/stores',
      queryParameters: {
        if (lat != null && lng != null) ...{
          'lat': lat,
          'lng': lng,
          'radius': radius,
        },
        if (category != null && category != 'all') 'category': category,
        if (search != null && search.isNotEmpty) 'search': search,
      },
    );

    final data = response.data as Map<String, dynamic>;
    final list = (data['data'] as List?) ?? const [];
    return list
        .map((e) => StoreModel.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<({StoreModel store, List<MenuItemModel> menu})> fetchStoreMenu(
      String storeId,
      ) async {
    final response = await _api.dio.get('/stores/$storeId/menu');
    final data = response.data['data'] as Map<String, dynamic>;
    final store = StoreModel.fromJson(data['store'] as Map<String, dynamic>);
    final menu = ((data['menu'] as List?) ?? const [])
        .map((e) => MenuItemModel.fromJson(e as Map<String, dynamic>))
        .toList();
    return (store: store, menu: menu);
  }
}
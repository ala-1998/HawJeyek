import '../../../../core/network/api_service.dart';
import '../models/promotion_model.dart';

class PromotionRepository {
  Future<List<PromotionModel>> fetchByStore(String storeId) async {
    final res = await ApiService().dio.get('/promotions/store/$storeId');
    final list = (res.data['data'] as List? ?? [])
        .map((e) => PromotionModel.fromJson(e as Map<String, dynamic>))
        .toList();
    return list.where((p) => p.isActive).toList();
  }

  Future<Set<String>> fetchStoreIdsWithActivePromo() async {
    final res = await ApiService().dio.get('/promotions/stores-with-promo');
    final list = (res.data['data'] as List? ?? []).map((e) => e.toString());
    return list.toSet();
  }

  Future<List<PromotionModel>> fetchAllActive() async {
    final res = await ApiService().dio.get('/promotions/active');
    final list = (res.data['data'] as List? ?? [])
        .map((e) => PromotionModel.fromJson(e as Map<String, dynamic>))
        .toList();
    return list;
  }
}
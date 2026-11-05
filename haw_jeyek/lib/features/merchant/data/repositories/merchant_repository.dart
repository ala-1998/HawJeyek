import '../../../../core/network/api_service.dart';
import '../models/merchant_order_summary.dart';

class MerchantRepository {
  final ApiService _api = ApiService();

  Future<List<MerchantOrderSummary>> fetchActiveOrders() async {
    final response = await _api.dio.get(
      '/orders',
      queryParameters: {'status': 'active'},
    );
    final list = (response.data['data'] as List?) ?? const [];
    return list
        .map((e) => MerchantOrderSummary.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<void> updateOrderStatus(String orderId, String status) async {
    await _api.dio.patch(
      '/orders/$orderId/status',
      data: {'status': status},
    );
  }

  Future<List<MerchantStore>> fetchMyStores() async {
    final response = await _api.dio.get('/stores/mine');
    final list = (response.data['data'] as List?) ?? const [];
    return list
        .map((e) => MerchantStore.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<void> toggleStoresOpen(bool isOpen) async {
    await _api.dio.patch(
      '/stores/toggle-all',
      data: {'isOpen': isOpen},
    );
  }

  Future<void> merchantAcceptOrder(
      String orderId,
      int prepTimeMinutes,
      ) async {
    await _api.dio.patch(
      '/orders/$orderId/merchant-accept',
      data: {'prepTimeMinutes': prepTimeMinutes},
    );
  }
}
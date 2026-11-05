import '../../../../core/network/api_service.dart';
import '../models/courier_history_model.dart';
import '../models/courier_stats_model.dart';

class CourierRepository {
  final ApiService _api = ApiService();

  Future<void> toggleAvailability({
    required bool isAvailable,
    required double lat,
    required double lng,
  }) async {
    await _api.dio.patch(
      '/courier/availability',
      data: {
        'isAvailable': isAvailable,
        'lat': lat,
        'lng': lng,
      },
    );
  }

  Future<CourierStats> fetchStats() async {
    final response = await _api.dio.get('/courier/stats');
    return CourierStats.fromJson(
      response.data['data'] as Map<String, dynamic>,
    );
  }

  Future<Map<String, dynamic>?> fetchActiveOrder() async {
    final response = await _api.dio.get('/courier/active-order');
    final data = response.data['data'];
    if (data == null) return null;
    return Map<String, dynamic>.from(data as Map);
  }

  Future<void> acceptOrder(
      String orderId, {
        int? etaMinutes,
      }) async {
    await _api.dio.post(
      '/orders/$orderId/accept',
      data: {
        if (etaMinutes != null) 'etaMinutes': etaMinutes,
      },
    );
  }

  Future<void> rejectOrder(String orderId) async {
    await _api.dio.post('/orders/$orderId/reject');
  }

  Future<void> patchOrderStatus(String orderId, String status) async {
    await _api.dio.patch(
      '/orders/$orderId/status',
      data: {'status': status},
    );
  }

  Future<void> releaseCurrentOrder() async {
    await _api.dio.post('/courier/release-order');
  }
  Future<Map<String, dynamic>?> fetchPendingOffer() async {
    final response = await _api.dio.get('/courier/pending-offers');
    final data = response.data['data'];
    if (data == null) return null;
    return Map<String, dynamic>.from(data as Map);
  }

  Future<CourierHistory> fetchHistory({String period = 'today'}) async {
    final response = await _api.dio.get(
      '/courier/history',
      queryParameters: {'period': period},
    );
    return CourierHistory.fromJson(
      response.data['data'] as Map<String, dynamic>,
    );
  }
}
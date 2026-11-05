import 'package:dio/dio.dart';
import '../../../../core/network/api_service.dart';
import '../models/order_model.dart';

class OrderRepository {
  final ApiService _api = ApiService();

  Future<OrderModel> createOrder({
    required String storeId,
    required List<Map<String, dynamic>> items,
    required String address,
    required double lat,
    required double lng,
    required String paymentMethod,
    String notes = '',
  }) async {
    final response = await _api.dio.post(
      '/orders',
      data: {
        'storeId': storeId,
        'items': items,
        'deliveryAddress': {
          'label': 'Domicile',
          'address': address,
          'lat': lat,
          'lng': lng,
        },
        'paymentMethod': paymentMethod,
        'notes': notes,
      },
    );

    final data = response.data['data'] as Map<String, dynamic>;
    return OrderModel.fromJson(data['order'] as Map<String, dynamic>);
  }
  Future<void> cancelOrder(String orderId) async {
    await _api.dio.patch(
      '/orders/$orderId/status',
      data: {'status': 'CANCELLED', 'cancelReason': 'Annulée par le client'},
    );
  }
}
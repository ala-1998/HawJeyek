import '../../../../core/network/api_service.dart';
import '../models/order_model.dart';

class PromoValidationResult {
  final String code;
  final double subtotal;
  final double discountAmount;
  final double deliveryFee;
  final double total;

  const PromoValidationResult({
    required this.code,
    required this.subtotal,
    required this.discountAmount,
    required this.deliveryFee,
    required this.total,
  });
}

class OrderRepository {
  final ApiService _api = ApiService();

  Future<PromoValidationResult> validatePromoCode({
    required String storeId,
    required List<Map<String, dynamic>> items,
    required String code,
  }) async {
    final response = await _api.dio.post(
      '/orders/validate-promo',
      data: {'storeId': storeId, 'items': items, 'code': code},
    );
    final data = response.data['data'] as Map<String, dynamic>;
    return PromoValidationResult(
      code: data['code'] as String,
      subtotal: (data['subtotal'] as num).toDouble(),
      discountAmount: (data['discountAmount'] as num).toDouble(),
      deliveryFee: (data['deliveryFee'] as num).toDouble(),
      total: (data['total'] as num).toDouble(),
    );
  }

  Future<OrderModel> createOrder({
    required String storeId,
    required List<Map<String, dynamic>> items,
    required String address,
    required double lat,
    required double lng,
    required String paymentMethod,
    String notes = '',
    String? promoCode,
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
        if (promoCode != null && promoCode.isNotEmpty) 'promoCode': promoCode,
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
import 'package:dio/dio.dart';

import '../../../../core/network/api_service.dart';
import '../models/delivery_offer_model.dart';
import '../models/on_demand_delivery_model.dart';

class OnDemandDeliveryRepository {
  final ApiService _api = ApiService();

  Future<T> _request<T>(Future<T> Function() action) async {
    try {
      return await action();
    } on DioException catch (error) {
      final responseData = error.response?.data;
      final message = responseData is Map
          ? responseData['message']?.toString()
          : null;
      throw Exception(
        message != null && message.isNotEmpty
            ? message
            : error.message ?? 'Une erreur réseau est survenue.',
      );
    }
  }

  Map<String, dynamic> _map(dynamic value) {
    if (value is Map<String, dynamic>) return value;
    if (value is Map) return Map<String, dynamic>.from(value);
    throw const FormatException('Réponse serveur invalide.');
  }

  dynamic _data(dynamic responseData) => _map(responseData)['data'];

  Future<OnDemandDeliveryModel> createDelivery({
    required String description,
    required OnDemandAddress pickupAddress,
    required OnDemandAddress dropoffAddress,
    String? notes,
    String? size,
  }) {
    return _request(() async {
      final response = await _api.dio.post(
        '/on-demand-deliveries',
        data: {
          'description': description,
          'pickupAddress': pickupAddress.toJson(),
          'dropoffAddress': dropoffAddress.toJson(),
          if (notes?.trim().isNotEmpty ?? false) 'notes': notes?.trim(),
          'size': ?size,
        },
      );
      final data = _data(response.data);
      return OnDemandDeliveryModel.fromJson(_map(data['delivery']));
    });
  }

  Future<List<OnDemandDeliveryModel>> fetchMyDeliveries() {
    return _request(() async {
      final response = await _api.dio.get('/on-demand-deliveries/mine');
      final rows = _data(response.data);
      return rows is List
          ? rows
                .whereType<Map>()
                .map(
                  (item) => OnDemandDeliveryModel.fromJson(
                    Map<String, dynamic>.from(item),
                  ),
                )
                .toList()
          : const [];
    });
  }

  Future<OnDemandDeliveryModel> fetchDeliveryById(String id) {
    return _request(() async {
      final response = await _api.dio.get('/on-demand-deliveries/$id');
      return OnDemandDeliveryModel.fromJson(_data(response.data));
    });
  }

  Future<List<DeliveryOfferModel>> fetchOffersForDelivery(String deliveryId) {
    return _request(() async {
      final response = await _api.dio.get(
        '/on-demand-deliveries/$deliveryId/offers',
      );
      final rows = _data(response.data);
      return rows is List
          ? rows
                .whereType<Map>()
                .map(
                  (item) => DeliveryOfferModel.fromJson(
                    Map<String, dynamic>.from(item),
                  ),
                )
                .toList()
          : const [];
    });
  }

  Future<OnDemandDeliveryModel> acceptOffer(String deliveryId, String offerId) {
    return _request(() async {
      await _api.dio.post(
        '/on-demand-deliveries/$deliveryId/offers/$offerId/accept',
      );
      return fetchDeliveryById(deliveryId);
    });
  }

  Future<void> rejectOffer(String deliveryId, String offerId) {
    return _request(() async {
      await _api.dio.post(
        '/on-demand-deliveries/$deliveryId/offers/$offerId/reject',
      );
    });
  }

  Future<OnDemandDeliveryModel> cancelDelivery(String id, {String? reason}) {
    return _request(() async {
      final response = await _api.dio.post(
        '/on-demand-deliveries/$id/cancel',
        data: {
          if (reason != null && reason.trim().isNotEmpty)
            'reason': reason.trim(),
        },
      );
      final data = _data(response.data);
      return OnDemandDeliveryModel.fromJson(_map(data['delivery']));
    });
  }
}

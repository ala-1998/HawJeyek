import 'package:dio/dio.dart';

import '../../../../../core/network/api_service.dart';
import '../../../../on_demand_delivery/data/models/delivery_offer_model.dart';
import '../../../../on_demand_delivery/data/models/on_demand_delivery_model.dart';

class CourierOnDemandRepository {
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

  Future<List<OnDemandDeliveryModel>> fetchAvailable() {
    return _request(() async {
      final response = await _api.dio.get('/on-demand-deliveries/available');
      return _parseDeliveries(_data(response.data));
    });
  }

  Future<List<OnDemandDeliveryModel>> fetchMyAssignments() {
    return _request(() async {
      final response = await _api.dio.get('/on-demand-deliveries/assignments');
      return _parseDeliveries(_data(response.data));
    });
  }

  Future<OnDemandDeliveryModel> fetchDeliveryById(String deliveryId) {
    return _request(() async {
      final response = await _api.dio.get('/on-demand-deliveries/$deliveryId');
      return OnDemandDeliveryModel.fromJson(_map(_data(response.data)));
    });
  }

  Future<DeliveryOfferModel> submitOffer({
    required String deliveryId,
    required double amount,
    String? message,
  }) {
    return _request(() async {
      final response = await _api.dio.post(
        '/on-demand-deliveries/$deliveryId/offers',
        data: {
          'amount': amount,
          if (message?.trim().isNotEmpty ?? false) 'message': message?.trim(),
        },
      );
      final data = _map(_data(response.data));
      return DeliveryOfferModel.fromJson(_map(data['offer']));
    });
  }

  Future<OnDemandDeliveryModel> updateStatus({
    required String deliveryId,
    required String status,
    String? note,
    String? confirmationCode,
  }) {
    return _request(() async {
      final response = await _api.dio.patch(
        '/on-demand-deliveries/$deliveryId/status',
        data: {
          'status': status,
          if (note?.trim().isNotEmpty ?? false) 'note': note?.trim(),
          'confirmationCode': ?confirmationCode,
        },
      );
      final data = _map(_data(response.data));
      return OnDemandDeliveryModel.fromJson(_map(data['delivery']));
    });
  }

  Future<OnDemandDeliveryModel> cancel({
    required String deliveryId,
    String? reason,
  }) {
    return _request(() async {
      final response = await _api.dio.post(
        '/on-demand-deliveries/$deliveryId/cancel',
        data: {
          if (reason?.trim().isNotEmpty ?? false) 'reason': reason?.trim(),
        },
      );
      final data = _map(_data(response.data));
      return OnDemandDeliveryModel.fromJson(_map(data['delivery']));
    });
  }

  List<OnDemandDeliveryModel> _parseDeliveries(dynamic data) {
    if (data is! List) {
      throw const FormatException('Liste de livraisons invalide.');
    }
    return data
        .whereType<Map>()
        .map(
          (item) =>
              OnDemandDeliveryModel.fromJson(Map<String, dynamic>.from(item)),
        )
        .toList();
  }
}

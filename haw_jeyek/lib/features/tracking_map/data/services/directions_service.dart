import 'dart:convert';
import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_polyline_points/flutter_polyline_points.dart';

import '../models/tracking_models.dart';

class DirectionsService {
  DirectionsService._internal();
  static final DirectionsService instance = DirectionsService._internal();

  final Dio _dio = Dio();

  // Cache mémoire : clé arrondie à ~100m → réutilise les routes
  final Map<String, List<LatLngPoint>> _cache = {};
  static const Duration _cacheTtl = Duration(minutes: 3);
  final Map<String, DateTime> _cacheTime = {};

  static const String _apiKey = String.fromEnvironment('GOOGLE_MAPS_API_KEY');

  /// Récupère la polyline entre deux points.
  /// Cache hit si les 2 endpoints sont à <100m de la dernière requête.
  Future<List<LatLngPoint>> getRoute({
    required LatLngPoint origin,
    required LatLngPoint destination,
  }) async {
    final key = _makeKey(origin, destination);

    // Cache hit + non expiré → return immédiat
    final cached = _cache[key];
    final cachedAt = _cacheTime[key];
    if (cached != null &&
        cachedAt != null &&
        DateTime.now().difference(cachedAt) < _cacheTtl) {
      return cached;
    }

    try {
      final response = await _dio.get(
        'https://maps.googleapis.com/maps/api/directions/json',
        queryParameters: {
          'origin': '${origin.lat},${origin.lng}',
          'destination': '${destination.lat},${destination.lng}',
          'mode': 'driving',
          'key': _apiKey,
        },
        options: Options(responseType: ResponseType.plain),
      );

      final body = jsonDecode(response.data as String) as Map<String, dynamic>;
      final routes = body['routes'] as List?;
      if (routes == null || routes.isEmpty) return const [];

      final encoded = routes.first['overview_polyline']['points'] as String;
      final points = PolylinePoints()
          .decodePolyline(encoded)
          .map((p) => LatLngPoint(p.latitude, p.longitude))
          .toList();

      _cache[key] = points;
      _cacheTime[key] = DateTime.now();

      // Cleanup si trop d'entrées
      if (_cache.length > 50) {
        final oldest = _cacheTime.entries.reduce(
              (a, b) => a.value.isBefore(b.value) ? a : b,
        );
        _cache.remove(oldest.key);
        _cacheTime.remove(oldest.key);
      }

      return points;
    } catch (e) {
      debugPrint('[Directions] error: $e');
      return cached ?? const [];
    }
  }

  String _makeKey(LatLngPoint a, LatLngPoint b) {
    String round(double v) => (v * 1000).round().toString();
    return '${round(a.lat)},${round(a.lng)}|${round(b.lat)},${round(b.lng)}';
  }
}
import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

class ApiService {
  ApiService._internal() {
    _dio = Dio(
      BaseOptions(
        baseUrl: baseUrl,
        connectTimeout: const Duration(seconds: 20),
        receiveTimeout: const Duration(seconds: 20),
        sendTimeout: const Duration(seconds: 20),
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
      ),
    );

    _dio.interceptors.addAll([
      _authInterceptor(),
      _errorInterceptor(),
      _loggingInterceptor(),
    ]);
  }

  static final ApiService _instance = ApiService._internal();
  factory ApiService() => _instance;

  static const String _androidEmulatorHost = '192.168.1.15';
  static const String _defaultHost = 'localhost';
  static const int _port = 5000;
  static const String _apiPath = '/api';
  static const String _tokenKey = 'hawjeyek_auth_token';
  static const String _configuredApiUrl = String.fromEnvironment(
    'API_BASE_URL',
  );

  late final Dio _dio;
  final FlutterSecureStorage _storage = const FlutterSecureStorage();

  Dio get dio => _dio;

  static String get baseUrl {
    if (_configuredApiUrl.isNotEmpty) {
      if (kReleaseMode && !_configuredApiUrl.startsWith('https://')) {
        throw StateError('API_BASE_URL must use HTTPS in release builds.');
      }
      return _configuredApiUrl;
    }
    if (kReleaseMode) {
      throw StateError('Set API_BASE_URL for release builds.');
    }
    return 'http://${_resolveHost()}:$_port$_apiPath';
  }

  static String _resolveHost() {
    if (kIsWeb) return _defaultHost;
    if (defaultTargetPlatform == TargetPlatform.android) {
      return _androidEmulatorHost;
    }
    return _defaultHost;
  }

  Interceptor _authInterceptor() {
    return InterceptorsWrapper(
      onRequest: (options, handler) async {
        final token = await _storage.read(key: _tokenKey);
        if (token != null && token.isNotEmpty) {
          options.headers['Authorization'] = 'Bearer $token';
        }
        handler.next(options);
      },
      onError: (error, handler) async {
        if (error.response?.statusCode == 401) {
          await _storage.delete(key: _tokenKey);
        }
        handler.next(error);
      },
    );
  }

  Interceptor _errorInterceptor() {
    return InterceptorsWrapper(
      onError: (DioException error, handler) {
        final mapped = DioException(
          requestOptions: error.requestOptions,
          response: error.response,
          type: error.type,
          error: _humanReadableError(error),
        );
        handler.next(mapped);
      },
    );
  }

  Interceptor _loggingInterceptor() {
    return LogInterceptor(
      request: true,
      requestHeader: false,
      requestBody: true,
      responseHeader: false,
      responseBody: true,
      error: true,
      logPrint: (obj) => debugPrint('[HawJeyek API] $obj'),
    );
  }

  String _humanReadableError(DioException error) {
    switch (error.type) {
      case DioExceptionType.connectionTimeout:
      case DioExceptionType.sendTimeout:
      case DioExceptionType.receiveTimeout:
        return 'Délai de connexion dépassé. Vérifiez votre réseau.';
      case DioExceptionType.connectionError:
        return 'Impossible de joindre le serveur.';
      case DioExceptionType.badResponse:
        final data = error.response?.data;
        if (data is Map && data['message'] != null) {
          return data['message'].toString();
        }
        return 'Erreur serveur (${error.response?.statusCode}).';
      case DioExceptionType.cancel:
        return 'Requête annulée.';
      default:
        return 'Une erreur inattendue est survenue.';
    }
  }

  Future<String?> getToken() => _storage.read(key: _tokenKey);

  Future<void> saveToken(String token) =>
      _storage.write(key: _tokenKey, value: token);

  Future<void> clearToken() => _storage.delete(key: _tokenKey);
}

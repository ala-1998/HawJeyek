import 'package:dio/dio.dart';
import '../../../../core/network/api_service.dart';
import '../models/user_model.dart';

class AuthRepository {
  final ApiService _api = ApiService();

  Future<({UserModel user, String token})> login({
    required String email,
    required String password,
  }) async {
    final Response response = await _api.dio.post(
      '/auth/login',
      data: {'email': email, 'password': password},
    );

    final data = response.data as Map<String, dynamic>;
    final token = data['token'] as String;
    final user = UserModel.fromJson(data['user'] as Map<String, dynamic>);

    await _api.saveToken(token);
    return (user: user, token: token);
  }

  Future<({UserModel user, String token})> register({
    required String name,
    required String email,
    required String phone,
    required String password,
    required String role,
  }) async {
    final Response response = await _api.dio.post(
      '/auth/register',
      data: {
        'name': name,
        'email': email,
        'phone': phone,
        'password': password,
        'role': role,
      },
    );

    final data = response.data as Map<String, dynamic>;
    final token = data['token'] as String;
    final user = UserModel.fromJson(data['user'] as Map<String, dynamic>);

    await _api.saveToken(token);
    return (user: user, token: token);
  }
  /// Restaure la session au démarrage : lit le token + appelle /auth/me
  Future<UserModel?> restoreSession() async {
    final token = await _api.getToken();
    if (token == null || token.isEmpty) return null;

    try {
      final response = await _api.dio.get('/auth/me');
      final data = response.data as Map<String, dynamic>;
      final userJson = data['user'] as Map<String, dynamic>;
      return UserModel.fromJson(userJson);
    } catch (_) {
      // Token invalide ou expiré → on nettoie
      await _api.clearToken();
      return null;
    }
  }

  Future<void> logout() => _api.clearToken();
}
import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';

import '../../../../core/network/api_service.dart';
import '../../../../core/network/socket_service.dart';
import '../../../../core/services/notification_service.dart';
import '../../data/models/user_model.dart';
import '../../data/repositories/auth_repository.dart';

class AuthProvider extends ChangeNotifier {
  AuthProvider({AuthRepository? repository})
      : _repository = repository ?? AuthRepository();

  final AuthRepository _repository;

  UserModel? _user;
  bool _isLoading = false;
  bool _isRestoring = false;
  String? _errorMessage;

  UserModel? get user => _user;
  bool get isLoading => _isLoading;
  bool get isRestoring => _isRestoring;
  String? get errorMessage => _errorMessage;
  bool get isAuthenticated => _user != null;

  // ---------- Login ----------

  Future<bool> login({
    required String email,
    required String password,
  }) async {
    _setLoading(true);
    _errorMessage = null;

    try {
      final result = await _repository.login(email: email, password: password);
      _user = result.user;

      debugPrint('🟣 [AuthProvider.login] Rôle: ${result.user.role}');
      debugPrint('🟣 [AuthProvider.login] Token: ${result.token.substring(0, 20)}...');
      debugPrint('🟣 [AuthProvider.login] Appel SocketService.connect()...');

      await SocketService.instance.connect(token: result.token);

      debugPrint('🟣 [AuthProvider.login] SocketService.connect() terminé');

      await NotificationService.instance.registerToken();

      _setLoading(false);
      return true;
    } catch (e) {
      debugPrint('🔴 [AuthProvider.login] Erreur: $e');
      _errorMessage = _extractError(e);
      _setLoading(false);
      return false;
    }
  }

  // ---------- Register ----------

  Future<bool> register({
    required String name,
    required String email,
    required String phone,
    required String password,
    required String role,
  }) async {
    _setLoading(true);
    _errorMessage = null;

    try {
      final result = await _repository.register(
        name: name,
        email: email,
        phone: phone,
        password: password,
        role: role,
      );
      _user = result.user;

      await SocketService.instance.connect(token: result.token);
      await NotificationService.instance.registerToken();

      _setLoading(false);
      return true;
    } catch (e) {
      _errorMessage = _extractError(e);
      _setLoading(false);
      return false;
    }
  }

  // ---------- Restore session ----------

  Future<String?> restoreSession() async {
    _isRestoring = true;

    try {
      final user = await _repository.restoreSession();
      if (user != null) {
        _user = user;

        final api = ApiService();
        final token = await api.getToken();
        if (token != null && token.isNotEmpty) {
          await SocketService.instance.connect(token: token);
          await NotificationService.instance.registerToken();
        }

        _isRestoring = false;
        notifyListeners();
        return user.role;
      }
      _user = null;
      _isRestoring = false;
      notifyListeners();
      return null;
    } catch (_) {
      _user = null;
      _isRestoring = false;
      notifyListeners();
      return null;
    }
  }

  // ---------- Logout ----------

  Future<void> logout() async {
    debugPrint('🟠 [AuthProvider.logout] Début');

    debugPrint('🟠 [AuthProvider.logout] Appel SocketService.disconnect()');
    await SocketService.instance.disconnect();
    debugPrint('🟠 [AuthProvider.logout] SocketService.disconnect() terminé');

    try {
      await NotificationService.instance.unregisterToken();
    } catch (_) {}

    await _repository.logout();
    debugPrint('🟠 [AuthProvider.logout] _repository.logout() terminé');

    _user = null;
    _errorMessage = null;
    notifyListeners();
    debugPrint('🟠 [AuthProvider.logout] Fini');
  }

  void clearError() {
    if (_errorMessage == null) return;
    _errorMessage = null;
    notifyListeners();
  }

  void _setLoading(bool value) {
    _isLoading = value;
    notifyListeners();
  }

  String _extractError(Object e) {
    if (e is DioException) {
      final serverMessage = e.response?.data;
      if (serverMessage is Map && serverMessage['message'] != null) {
        return serverMessage['message'].toString();
      }
      if (e.error is String) return e.error as String;
      return e.message ?? 'Erreur de communication avec le serveur.';
    }
    return 'Une erreur inattendue est survenue.';
  }
}
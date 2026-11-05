import 'dart:async';

import 'package:flutter/foundation.dart';

import '../../../../core/network/api_service.dart';
import '../../../../core/network/socket_service.dart';
import '../../data/models/client_order_summary.dart';

class ClientOrdersProvider extends ChangeNotifier {
  ClientOrdersProvider() {
    _attachSocketListeners();
    _attachConnectionListener();
  }

  final ApiService _api = ApiService();
  final SocketService _socket = SocketService.instance;

  List<ClientOrderSummary> _orders = const [];
  bool _loading = false;
  String? _error;
  StreamSubscription? _connSub;
  StreamSubscription? _statusSub;
  bool _listenersAttached = false;

  List<ClientOrderSummary> get orders => _orders;
  bool get loading => _loading;
  String? get error => _error;

  List<ClientOrderSummary> get activeOrders =>
      _orders.where((o) => o.isActive).toList();

  List<ClientOrderSummary> get pastOrders =>
      _orders.where((o) => !o.isActive).toList();

  bool get hasActiveOrders => activeOrders.isNotEmpty;

  // ---------- Chargement ----------

  Future<void> refresh() async {
    _loading = true;
    _error = null;
    notifyListeners();

    try {
      final response = await _api.dio.get('/orders');
      final list = (response.data['data'] as List?) ?? const [];
      _orders = list
          .map((e) => ClientOrderSummary.fromJson(e as Map<String, dynamic>))
          .toList();
    } catch (e) {
      _error = e.toString();
    } finally {
      _loading = false;
      notifyListeners();
    }
  }

  void clearError() {
    if (_error == null) return;
    _error = null;
    notifyListeners();
  }

  // ---------- Socket ----------

  void _attachConnectionListener() {
    _connSub = _socket.connectionStream.listen((connected) {
      if (connected && !_listenersAttached) {
        _attachSocketListeners();
      }
    });
  }

  void _attachSocketListeners() {
    if (_listenersAttached) return;
    _listenersAttached = true;

    _statusSub = _socket.orderStatusStream.listen((map) {
      try {
        final orderId = map['orderId']?.toString();
        final status = map['status']?.toString();
        if (orderId == null || status == null) return;

        _updateOrderStatus(orderId, status);
      } catch (e) {
        debugPrint('[ClientOrders] order_status error: $e');
      }
    });
  }

  void _updateOrderStatus(String orderId, String newStatus) {
    bool changed = false;
    _orders = _orders.map((o) {
      if (o.id != orderId) return o;
      if (o.status == newStatus) return o;
      changed = true;
      return o.copyWith(status: newStatus);
    }).toList();

    if (changed) {
      notifyListeners();
    }
  }

  @override
  void dispose() {
    _connSub?.cancel();
    _statusSub?.cancel();
    super.dispose();
  }
}
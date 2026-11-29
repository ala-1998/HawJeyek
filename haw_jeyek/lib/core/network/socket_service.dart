import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;

import 'api_service.dart';

class SocketService {
  SocketService._internal();
  static final SocketService instance = SocketService._internal();

  io.Socket? _socket;
  bool _connected = false;
  String? _currentToken; // ✅ Track le token utilisé

  final StreamController<bool> _connectionController =
      StreamController<bool>.broadcast();
  final StreamController<Map<String, dynamic>> _orderStatusCtrl =
      StreamController<Map<String, dynamic>>.broadcast();
  final StreamController<Map<String, dynamic>> _courierPositionCtrl =
      StreamController<Map<String, dynamic>>.broadcast();
  final StreamController<Map<String, dynamic>> _newOrderCtrl =
      StreamController<Map<String, dynamic>>.broadcast();
  final StreamController<Map<String, dynamic>> _newOrderAvailableCtrl =
      StreamController<Map<String, dynamic>>.broadcast();
  final StreamController<Map<String, dynamic>> _orderTakenCtrl =
      StreamController<Map<String, dynamic>>.broadcast();
  final StreamController<Map<String, dynamic>> _orderAssignedToDriverCtrl =
      StreamController<Map<String, dynamic>>.broadcast();
  final StreamController<Map<String, dynamic>> _onDemandNewCtrl =
      StreamController<Map<String, dynamic>>.broadcast();
  final StreamController<Map<String, dynamic>> _onDemandOfferReceivedCtrl =
      StreamController<Map<String, dynamic>>.broadcast();
  final StreamController<Map<String, dynamic>> _onDemandOfferAcceptedCtrl =
      StreamController<Map<String, dynamic>>.broadcast();
  final StreamController<Map<String, dynamic>> _onDemandOfferRejectedCtrl =
      StreamController<Map<String, dynamic>>.broadcast();
  final StreamController<Map<String, dynamic>> _onDemandStatusChangedCtrl =
      StreamController<Map<String, dynamic>>.broadcast();
  final StreamController<Map<String, dynamic>> _onDemandCancelledCtrl =
      StreamController<Map<String, dynamic>>.broadcast();

  Stream<bool> get connectionStream => _connectionController.stream;
  Stream<Map<String, dynamic>> get orderStatusStream => _orderStatusCtrl.stream;
  Stream<Map<String, dynamic>> get courierPositionStream =>
      _courierPositionCtrl.stream;
  Stream<Map<String, dynamic>> get newOrderStream => _newOrderCtrl.stream;
  Stream<Map<String, dynamic>> get newOrderAvailableStream =>
      _newOrderAvailableCtrl.stream;
  Stream<Map<String, dynamic>> get orderTakenStream => _orderTakenCtrl.stream;
  Stream<Map<String, dynamic>> get orderAssignedToDriverStream =>
      _orderAssignedToDriverCtrl.stream;
  Stream<Map<String, dynamic>> get onDemandNewStream => _onDemandNewCtrl.stream;
  Stream<Map<String, dynamic>> get onDemandOfferReceivedStream =>
      _onDemandOfferReceivedCtrl.stream;
  Stream<Map<String, dynamic>> get onDemandOfferAcceptedStream =>
      _onDemandOfferAcceptedCtrl.stream;
  Stream<Map<String, dynamic>> get onDemandOfferRejectedStream =>
      _onDemandOfferRejectedCtrl.stream;
  Stream<Map<String, dynamic>> get onDemandStatusChangedStream =>
      _onDemandStatusChangedCtrl.stream;
  Stream<Map<String, dynamic>> get onDemandCancelledStream =>
      _onDemandCancelledCtrl.stream;

  bool get isConnected => _connected;
  io.Socket? get socket => _socket;
  String? get currentToken => _currentToken;

  static String get _wsUrl {
    final base = ApiService.baseUrl;
    return base.replaceFirst('/api', '');
  }

  Future<void> connect({required String token}) async {
    debugPrint(
      '🔵 [Socket.connect] token reçu (20 premiers): ${token.substring(0, 20)}...',
    );
    debugPrint(
      '🔵 [Socket.connect] _currentToken actuel: ${_currentToken?.substring(0, 20) ?? "null"}...',
    );
    debugPrint('🔵 [Socket.connect] _connected: $_connected');
    debugPrint('🔵 [Socket.connect] _socket != null: ${_socket != null}');

    // Déjà connecté avec le même token
    if (_socket != null && _connected && _currentToken == token) {
      debugPrint('🟢 [Socket.connect] Déjà connecté — return early');
      return;
    }

    // Détruire l'ancien
    if (_socket != null) {
      debugPrint('🟡 [Socket.connect] Destruction ancien socket');
      await disconnect();
    }

    _currentToken = token;
    debugPrint(
      '🟡 [Socket.connect] Nouveau socket avec token courier/client...',
    );

    // ✅ CONSTRUIRE les options comme Map pour ajouter forceNew
    final opts = io.OptionBuilder()
        .setTransports(['websocket'])
        .disableAutoConnect()
        .setAuth({'token': token})
        .enableReconnection()
        .setReconnectionAttempts(10)
        .setReconnectionDelay(2000)
        .build();

    // ✅ FIX CRITIQUE : force un NOUVEAU Manager à chaque connexion
    opts['forceNew'] = true;

    _socket = io.io(_wsUrl, opts);

    _socket!.onConnect((_) {
      _connected = true;
      _connectionController.add(true);
      debugPrint('🟢 [Socket] ✅ connected');
    });

    _socket!.onDisconnect((_) {
      _connected = false;
      _connectionController.add(false);
      debugPrint('🔴 [Socket] disconnected');
    });

    _socket!.onConnectError((err) {
      _connected = false;
      _connectionController.add(false);
      debugPrint('❌ [Socket] error: $err');
    });

    _socket!.on('order_status', (data) {
      try {
        _orderStatusCtrl.add(Map<String, dynamic>.from(data as Map));
      } catch (e) {
        debugPrint('[Socket] order_status parse: $e');
      }
    });

    _socket!.on('courier_position', (data) {
      try {
        _courierPositionCtrl.add(Map<String, dynamic>.from(data as Map));
      } catch (e) {
        debugPrint('[Socket] courier_position parse: $e');
      }
    });

    _socket!.on('new_order', (data) {
      try {
        _newOrderCtrl.add(Map<String, dynamic>.from(data as Map));
      } catch (e) {
        debugPrint('[Socket] new_order parse: $e');
      }
    });

    _socket!.on('new_order_available', (data) {
      try {
        _newOrderAvailableCtrl.add(Map<String, dynamic>.from(data as Map));
      } catch (e) {
        debugPrint('[Socket] new_order_available parse: $e');
      }
    });

    _socket!.on('order_taken', (data) {
      try {
        _orderTakenCtrl.add(Map<String, dynamic>.from(data as Map));
      } catch (e) {
        debugPrint('[Socket] order_taken parse: $e');
      }
    });

    _socket!.on('order_assigned_to_driver', (data) {
      try {
        _orderAssignedToDriverCtrl.add(Map<String, dynamic>.from(data as Map));
      } catch (e) {
        debugPrint('[Socket] order_assigned_to_driver parse: $e');
      }
    });

    _listenMapEvent(_socket!, 'onDemand:new', _onDemandNewCtrl);
    _listenMapEvent(
      _socket!,
      'onDemand:offerReceived',
      _onDemandOfferReceivedCtrl,
    );
    _listenMapEvent(
      _socket!,
      'onDemand:offerAccepted',
      _onDemandOfferAcceptedCtrl,
    );
    _listenMapEvent(
      _socket!,
      'onDemand:offerRejected',
      _onDemandOfferRejectedCtrl,
    );
    _listenMapEvent(
      _socket!,
      'onDemand:statusChanged',
      _onDemandStatusChangedCtrl,
    );
    _listenMapEvent(_socket!, 'onDemand:cancelled', _onDemandCancelledCtrl);

    _socket!.connect();
  }

  void _listenMapEvent(
    io.Socket socket,
    String event,
    StreamController<Map<String, dynamic>> controller,
  ) {
    socket.on(event, (data) {
      try {
        controller.add(Map<String, dynamic>.from(data as Map));
      } catch (error) {
        debugPrint('[Socket] $event parse: $error');
      }
    });
  }

  Future<void> disconnect() async {
    final old = _socket;

    if (old != null) {
      try {
        old.offAny();
        old.clearListeners();
        old.disconnect();
        old.dispose();
      } catch (e) {
        debugPrint('[Socket] disconnect error: $e');
      }
    }

    // ✅ Attendre un peu que la destruction soit propagée
    await Future.delayed(const Duration(milliseconds: 200));

    _socket = null;
    _connected = false;
    _currentToken = null;
    _connectionController.add(false);
    debugPrint('[Socket] 🛑 Disconnected + token cleared (forceNew ready)');
  }

  // ---------- Order room ----------

  void joinOrderRoom(String orderId) {
    _socket?.emit('join_order_room', {'orderId': orderId});
  }

  void leaveOrderRoom(String orderId) {
    _socket?.emit('leave_order_room', {'orderId': orderId});
  }

  void emitOrderClaimed(String orderId) {
    _socket?.emit('order_claimed', {'orderId': orderId});
  }

  void emitCourierLocation({
    required String orderId,
    required double lat,
    required double lng,
    double heading = 0,
  }) {
    _socket?.emit('courier_location_update', {
      'orderId': orderId,
      'lat': lat,
      'lng': lng,
      'heading': heading,
    });
  }

  // ---------- Compat API ----------

  void onCourierPosition(
    void Function(double lat, double lng, double heading) handler,
  ) {
    courierPositionStream.listen((map) {
      try {
        handler(
          (map['lat'] as num).toDouble(),
          (map['lng'] as num).toDouble(),
          (map['heading'] as num?)?.toDouble() ?? 0,
        );
      } catch (e) {
        debugPrint('[Socket] courier_position handler: $e');
      }
    });
  }

  void onOrderStatus(void Function(String status) handler) {
    orderStatusStream.listen((map) {
      try {
        handler(map['status'].toString());
      } catch (e) {
        debugPrint('[Socket] order_status handler: $e');
      }
    });
  }

  void onNewOrder(void Function(Map<String, dynamic> data) handler) {
    newOrderStream.listen(handler);
  }

  void onNewOrderAvailable(void Function(Map<String, dynamic> data) handler) {
    newOrderAvailableStream.listen(handler);
  }

  void onOrderTaken(void Function(String orderId) handler) {
    orderTakenStream.listen((map) {
      try {
        handler(map['orderId'].toString());
      } catch (e) {
        debugPrint('[Socket] order_taken handler: $e');
      }
    });
  }

  void onOrderAssignedToDriver(
    void Function(Map<String, dynamic> data) handler,
  ) {
    orderAssignedToDriverStream.listen(handler);
  }

  void dispose() {
    _connectionController.close();
    _orderStatusCtrl.close();
    _courierPositionCtrl.close();
    _newOrderCtrl.close();
    _newOrderAvailableCtrl.close();
    _orderTakenCtrl.close();
    _orderAssignedToDriverCtrl.close();
    _onDemandNewCtrl.close();
    _onDemandOfferReceivedCtrl.close();
    _onDemandOfferAcceptedCtrl.close();
    _onDemandOfferRejectedCtrl.close();
    _onDemandStatusChangedCtrl.close();
    _onDemandCancelledCtrl.close();
    disconnect();
  }
}

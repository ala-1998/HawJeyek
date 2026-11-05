import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

import '../../../../core/network/socket_service.dart';
import '../../data/models/merchant_order_summary.dart';
import '../../data/repositories/merchant_repository.dart';

class MerchantProvider extends ChangeNotifier {
  MerchantProvider() {
    _attachSocketListeners();
    _attachConnectionListener();
  }

  final MerchantRepository _repository = MerchantRepository();
  final SocketService _socket = SocketService.instance;

  List<MerchantOrderSummary> _orders = const [];
  List<MerchantStore> _stores = const [];
  bool _loading = false;
  bool _togglingStore = false;
  String? _error;
  StreamSubscription? _connSub;
  int _newOrdersCount = 0;
  bool _listenersAttached = false;

  List<MerchantOrderSummary> get orders => _orders;
  List<MerchantStore> get stores => _stores;
  bool get loading => _loading;
  bool get togglingStore => _togglingStore;
  String? get error => _error;
  int get newOrdersCount => _newOrdersCount;

  List<MerchantOrderSummary> get newOrders =>
      _orders.where((o) => o.isNew).toList();
  List<MerchantOrderSummary> get preparingOrders => _orders
      .where((o) => o.isAccepted || o.isAssigning)
      .toList();
  List<MerchantOrderSummary> get inProgressOrders => _orders
      .where((o) =>
  o.isDriverAccepted || o.isArrived || o.isPickedUp)
      .toList();

  bool get allStoresOpen =>
      _stores.isNotEmpty && _stores.every((s) => s.isOpen);

  int _lastAssignedCount = 0;
  int get lastAssignedCount => _lastAssignedCount;

  // ---------- Chargement ----------

  Future<void> refresh() async {
    _loading = true;
    _error = null;
    notifyListeners();
    _lastAssignedCount =
        _orders.where((o) => o.needsPrepConfirmation).length;

    try {
      final results = await Future.wait([
        _repository.fetchActiveOrders(),
        _repository.fetchMyStores(),
      ]);
      _orders = results[0] as List<MerchantOrderSummary>;
      _stores = results[1] as List<MerchantStore>;
      _newOrdersCount = _orders.where((o) => o.isNew).length;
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

  // ---------- Actions commande ----------

  Future<bool> acceptOrder(String orderId) async {
    try {
      await _repository.updateOrderStatus(
        orderId,
        'ACCEPTED_BY_RESTAURANT',
      );
      _updateLocalStatus(orderId, 'ACCEPTED_BY_RESTAURANT');
      return true;
    } catch (e) {
      _error = e.toString();
      notifyListeners();
      return false;
    }
  }

  Future<bool> refuseOrder(String orderId) async {
    try {
      await _repository.updateOrderStatus(orderId, 'CANCELLED');
      _removeLocalOrder(orderId);
      return true;
    } catch (e) {
      _error = e.toString();
      notifyListeners();
      return false;
    }
  }

  Future<bool> findCourier(String orderId) async {
    try {
      await _repository.updateOrderStatus(orderId, 'ASSIGNING_DRIVER');
      _updateLocalStatus(orderId, 'ASSIGNING_DRIVER');
      return true;
    } catch (e) {
      _error = e.toString();
      notifyListeners();
      return false;
    }
  }

  // ---------- Toggle Store ----------

  Future<bool> toggleStoreOpen(bool isOpen) async {
    _togglingStore = true;
    notifyListeners();

    try {
      await _repository.toggleStoresOpen(isOpen);
      _stores = _stores
          .map(
            (s) => MerchantStore(
          id: s.id,
          name: s.name,
          image: s.image,
          category: s.category,
          address: s.address,
          isOpen: isOpen,
        ),
      )
          .toList();
      return true;
    } catch (e) {
      _error = e.toString();
      return false;
    } finally {
      _togglingStore = false;
      notifyListeners();
    }
  }

  // ---------- Helpers internes ----------

  void _updateLocalStatus(String orderId, String newStatus) {
    _orders = _orders.map((o) {
      if (o.id != orderId) return o;
      return MerchantOrderSummary(
        id: o.id,
        reference: o.reference,
        status: newStatus,
        subtotal: o.subtotal,
        deliveryFee: o.deliveryFee,
        total: o.total,
        etaMinutes: o.etaMinutes,
        createdAt: o.createdAt,
        items: o.items,
        customerName: o.customerName,
        customerPhone: o.customerPhone,
        courierName: o.courierName,
        courierPhone: o.courierPhone,
        deliveryAddress: o.deliveryAddress,
        storeName: o.storeName,
        storeId: o.storeId,
      );
    }).toList();

    _newOrdersCount = _orders.where((o) => o.isNew).length;
    notifyListeners();
  }

  void _removeLocalOrder(String orderId) {
    _orders = _orders.where((o) => o.id != orderId).toList();
    _newOrdersCount = _orders.where((o) => o.isNew).length;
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

    _socket.onNewOrder((data) {
      Future.microtask(() async {
        await refresh();
      });
    });

    _socket.onOrderAssignedToDriver((data) {
      // Une commande est prête à être acceptée par le merchant
      HapticFeedback.heavyImpact();
      Future.microtask(() async {
        await refresh();
      });
    });
  }
  Future<bool> merchantAcceptOrder(
      String orderId,
      int prepTimeMinutes,
      ) async {
    try {
      await _repository.merchantAcceptOrder(orderId, prepTimeMinutes);
      _updateLocalStatus(orderId, 'ACCEPTED_BY_RESTAURANT');
      return true;
    } catch (e) {
      _error = e.toString();
      notifyListeners();
      return false;
    }
  }

  @override
  void dispose() {
    _connSub?.cancel();
    super.dispose();
  }
}
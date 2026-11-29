import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:geolocator/geolocator.dart';

import '../../../../core/network/socket_service.dart';
import '../../data/models/courier_stats_model.dart';
import '../../data/repositories/courier_repository.dart';

class CourierProvider extends ChangeNotifier {
  CourierProvider() {
    _attachSocketListeners();
    _attachConnectionListener();
  }
  bool _disposed = false;

  final CourierRepository _repository = CourierRepository();
  final SocketService _socket = SocketService.instance;

  CourierStats _stats = CourierStats.empty;
  PendingOrderOffer? _pendingOffer;
  Timer? _offerTimer;
  bool _loading = false;
  String? _error;
  StreamSubscription? _connSub;

  CourierStats get stats => _stats;
  PendingOrderOffer? get pendingOffer => _pendingOffer;
  bool get loading => _loading;
  String? get error => _error;

  // ---------- Init ----------

  Future<void> refresh() async {
    _loading = true;
    notifyListeners();
    try {
      _stats = await _repository.fetchStats();
      _error = null;
    } catch (e) {
      _error = e.toString();
    } finally {
      _loading = false;
      notifyListeners();
    }

    // ✅ NOUVEAU : cherche les offres en attente
    await _checkPendingOffer();
  }

  Future<void> _checkPendingOffer() async {
    // Pas de doublon : une offre est déjà affichée
    if (_pendingOffer != null) return;
    // Doit être online
    if (!_stats.isAvailable) return;
    // Déjà une course en cours
    if (_stats.currentOrderId != null) return;

    try {
      final data = await _repository.fetchPendingOffer();
      if (data == null) return;
      if (_disposed) return; // ✅ Utilise _disposed au lieu de mounted

      _pendingOffer = PendingOrderOffer.fromJson(data);
      _startOfferTimer();
      notifyListeners();
      debugPrint('🟢 [Courier] Offre en attente détectée → popup affichée');
    } catch (e) {
      debugPrint('❌ checkPendingOffer: $e');
    }
  }

  // ---------- Availability toggle ----------

  Future<bool> setAvailability(bool isAvailable) async {
    try {
      final pos = await _resolvePosition();
      await _repository.toggleAvailability(
        isAvailable: isAvailable,
        lat: pos.latitude,
        lng: pos.longitude,
      );
      _stats = CourierStats(
        isAvailable: isAvailable,
        currentOrderId: _stats.currentOrderId,
        ratingAvg: _stats.ratingAvg,
        ratingCount: _stats.ratingCount,
        earningsToday: _stats.earningsToday,
        deliveriesToday: _stats.deliveriesToday,
        totalDeliveries: _stats.totalDeliveries,
      );
      notifyListeners();
      return true;
    } catch (e) {
      _error = e.toString();
      notifyListeners();
      return false;
    }
  }

  Future<Position> _resolvePosition() async {
    try {
      var perm = await Geolocator.checkPermission();
      if (perm == LocationPermission.denied) {
        perm = await Geolocator.requestPermission();
      }
      if (perm == LocationPermission.denied ||
          perm == LocationPermission.deniedForever) {
        return _tunisFallback();
      }
      return await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.high,
        ),
      );
    } catch (_) {
      return _tunisFallback();
    }
  }

  Position _tunisFallback() => Position(
    latitude: 36.8065,
    longitude: 10.1815,
    timestamp: DateTime.now(),
    accuracy: 0,
    altitude: 0,
    altitudeAccuracy: 0,
    heading: 0,
    headingAccuracy: 0,
    speed: 0,
    speedAccuracy: 0,
  );

  // ---------- Socket ----------

  void _attachConnectionListener() {
    _connSub = _socket.connectionStream.listen((connected) {
      if (connected) _attachSocketListeners();
    });
  }

  void _attachSocketListeners() {
    _socket.onNewOrderAvailable((data) {
      _pendingOffer = PendingOrderOffer.fromJson(data);
      _startOfferTimer();
      notifyListeners();
    });

    _socket.onOrderTaken((orderId) {
      if (_pendingOffer != null && _pendingOffer!.orderId == orderId) {
        clearOffer();
      }
    });
  }

  void _startOfferTimer() {
    _offerTimer?.cancel();
    final offer = _pendingOffer;
    if (offer == null) return;
    final remaining = offer.expiresAt.difference(DateTime.now());
    _offerTimer = Timer(
      remaining.isNegative ? const Duration(seconds: 30) : remaining,
      clearOffer,
    );
  }

  // ---------- Accept / Reject ----------

  Future<bool> acceptPending({int etaMinutes = 20}) async {
    final offer = _pendingOffer;
    if (offer == null) return false;
    try {
      await _repository.acceptOrder(offer.orderId, etaMinutes: etaMinutes);
      _socket.emitOrderClaimed(offer.orderId);
      _pendingOffer = null;
      _offerTimer?.cancel();
      await refresh();
      return true;
    } catch (e) {
      _error = e.toString();
      notifyListeners();
      return false;
    }
  }

  Future<void> rejectPending() async {
    final offer = _pendingOffer;
    if (offer == null) return;
    try {
      await _repository.rejectOrder(offer.orderId);
    } catch (_) {}
    clearOffer();
  }

  void clearOffer() {
    _offerTimer?.cancel();
    _offerTimer = null;
    if (_pendingOffer != null) {
      _pendingOffer = null;
      notifyListeners();
    }
  }

  @override
  void dispose() {
    _disposed = true;
    _offerTimer?.cancel();
    _connSub?.cancel();
    super.dispose();
  }
}

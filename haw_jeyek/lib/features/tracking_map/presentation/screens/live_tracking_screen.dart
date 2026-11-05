import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:google_maps_flutter/google_maps_flutter.dart' as gmaps;

import '../../../../core/network/socket_service.dart';
import '../../../home_restaurant/data/repositories/store_repository.dart';
import '../../../reviews/presentation/screens/post_delivery_review_screen.dart';
import '../../data/models/tracking_models.dart';
import '../../data/services/directions_service.dart';

class LiveTrackingScreen extends StatefulWidget {
  final String orderId;
  final int initialEtaMinutes;
  final double destinationLat;
  final double destinationLng;
  final String address;
  final String storeName;      // ✅ NOUVEAU
  final String courierName;    // ✅ NOUVEAU

  const LiveTrackingScreen({
    super.key,
    required this.orderId,
    required this.initialEtaMinutes,
    required this.destinationLat,
    required this.destinationLng,
    required this.address,
    this.storeName = 'Le restaurant',      // ✅ NOUVEAU
    this.courierName = 'Le livreur',       // ✅ NOUVEAU
  });

  @override
  State<LiveTrackingScreen> createState() => _LiveTrackingScreenState();
}

class _LiveTrackingScreenState extends State<LiveTrackingScreen>
    with TickerProviderStateMixin {
  final SocketService _socket = SocketService.instance;
  final DirectionsService _directions = DirectionsService.instance;

  gmaps.GoogleMapController? _mapController;

  TrackingState _state = const TrackingState();

  // Interpolation du marker livreur
  late final AnimationController _markerAnimController;
  gmaps.LatLng? _markerFrom;
  gmaps.LatLng? _markerTo;

  // Routing
  bool _routeLoading = false;
  DateTime? _lastRouteFetch;
  static const Duration _routeThrottle = Duration(seconds: 20);

  StreamSubscription? _connSub;
  bool _wsConnected = false;

  @override
  void initState() {
    super.initState();

    _state = TrackingState(etaMinutes: widget.initialEtaMinutes);

    _markerAnimController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1200),
    )..addListener(_onMarkerTick);

    _bootstrap();
  }

  @override
  void dispose() {
    _markerAnimController.dispose();
    _connSub?.cancel();
    _socket.leaveOrderRoom(widget.orderId);
    _socket.socket?.off('courier_position');
    _socket.socket?.off('order_status');
    super.dispose();
  }

  Future<void> _bootstrap() async {
    // Connexion WS si pas déjà fait
    // (le token est géré côté ApiService/auth flow)
    _connSub = _socket.connectionStream.listen((connected) {
      if (mounted) setState(() => _wsConnected = connected);
      if (connected) {
        _socket.joinOrderRoom(widget.orderId);
      }
    });

    if (_socket.isConnected) {
      _wsConnected = true;
      _socket.joinOrderRoom(widget.orderId);
    }

    _socket.onCourierPosition((lat, lng, heading) {
      if (!mounted) return;
      _handleCourierUpdate(lat, lng, heading);
    });

    _socket.onOrderStatus((status) {
      if (!mounted) return;
      setState(() => _state = _state.copyWith(orderStatus: status));

      // ✅ Détection livraison → propose l'avis
      if (status == 'DELIVERED') {
        Future.delayed(const Duration(milliseconds: 800), () {
          if (!mounted) return;
          Navigator.of(context).pushReplacement(
            MaterialPageRoute(
              builder: (_) => PostDeliveryReviewScreen(
                orderId: widget.orderId,
                storeName: widget.storeName,
                courierName: widget.courierName,
                hasCourier: true,
              ),
            ),
          );
        });
      }
    });  }

  // ---------- Courier position handling ----------

  void _handleCourierUpdate(double lat, double lng, double heading) {
    final newPos = gmaps.LatLng(lat, lng);

    final snapshot = CourierSnapshot(
      lat: lat,
      lng: lng,
      heading: heading,
      at: DateTime.now(),
    );

    // Animation smooth : interpole entre l'ancien et le nouveau
    final previous = _state.courier;
    if (previous != null) {
      _markerFrom = gmaps.LatLng(previous.lat, previous.lng);
      _markerTo = newPos;
      _markerAnimController.forward(from: 0);
    } else {
      _markerFrom = newPos;
      _markerTo = newPos;
    }

    setState(() => _state = _state.copyWith(courier: snapshot));

    // Recalcule le trajet si throttle écoulé
    _maybeRefreshRoute(newPos);
  }

  void _onMarkerTick() {
    setState(() {}); // force rebuild avec interpolated position
  }

  gmaps.LatLng? get _animatedCourierPosition {
    if (_markerFrom == null || _markerTo == null) return null;
    final t = Curves.easeInOut.transform(_markerAnimController.value);
    return gmaps.LatLng(
      _markerFrom!.latitude + (_markerTo!.latitude - _markerFrom!.latitude) * t,
      _markerFrom!.longitude +
          (_markerTo!.longitude - _markerFrom!.longitude) * t,
    );
  }

  // ---------- Route refresh with throttle ----------

  Future<void> _maybeRefreshRoute(gmaps.LatLng courierPos) async {
    final now = DateTime.now();
    if (_lastRouteFetch != null &&
        now.difference(_lastRouteFetch!) < _routeThrottle) {
      return;
    }
    if (_routeLoading) return;

    _routeLoading = true;
    _lastRouteFetch = now;

    final route = await _directions.getRoute(
      origin: LatLngPoint(courierPos.latitude, courierPos.longitude),
      destination: LatLngPoint(
        widget.destinationLat,
        widget.destinationLng,
      ),
    );

    if (!mounted) return;

    setState(() {
      _state = _state.copyWith(route: route);
      _routeLoading = false;

      // ETA recalibré selon la route réelle (moyenne 25 km/h)
      if (route.length > 1) {
        double total = 0;
        for (int i = 1; i < route.length; i++) {
          total += _haversine(
            route[i - 1].lat,
            route[i - 1].lng,
            route[i].lat,
            route[i].lng,
          );
        }
        final minutes = math.max(3, (total / 25 * 60).round() + 3);
        _state = _state.copyWith(etaMinutes: minutes);
      }
    });

    _fitBounds();
  }

  double _haversine(double lat1, double lng1, double lat2, double lng2) {
    const R = 6371.0;
    double toRad(double d) => d * math.pi / 180;
    final dLat = toRad(lat2 - lat1);
    final dLng = toRad(lng2 - lng1);
    final a = math.sin(dLat / 2) * math.sin(dLat / 2) +
        math.cos(toRad(lat1)) *
            math.cos(toRad(lat2)) *
            math.sin(dLng / 2) *
            math.sin(dLng / 2);
    return 2 * R * math.asin(math.sqrt(a));
  }

  void _fitBounds() {
    final map = _mapController;
    if (map == null) return;

    final courier = _animatedCourierPosition;
    if (courier == null) return;

    final southWest = gmaps.LatLng(
      math.min(courier.latitude, widget.destinationLat),
      math.min(courier.longitude, widget.destinationLng),
    );
    final northEast = gmaps.LatLng(
      math.max(courier.latitude, widget.destinationLat),
      math.max(courier.longitude, widget.destinationLng),
    );

    map.animateCamera(
      gmaps.CameraUpdate.newLatLngBounds(
        gmaps.LatLngBounds(southwest: southWest, northeast: northEast),
        80,
      ),
    );
  }

  // ---------- UI ----------

  @override
  Widget build(BuildContext context) {
    final courierPos = _animatedCourierPosition ??
        gmaps.LatLng(
          widget.destinationLat,
          widget.destinationLng,
        );

    final markers = <gmaps.Marker>{
      gmaps.Marker(
        markerId: const gmaps.MarkerId('destination'),
        position: gmaps.LatLng(widget.destinationLat, widget.destinationLng),
        icon: gmaps.BitmapDescriptor.defaultMarkerWithHue(
          gmaps.BitmapDescriptor.hueRed,
        ),
        infoWindow: gmaps.InfoWindow(title: 'Livraison', snippet: widget.address),
      ),
      if (_state.courier != null)
        gmaps.Marker(
          markerId: const gmaps.MarkerId('courier'),
          position: courierPos,
          rotation: _state.courier!.heading,
          anchor: const Offset(0.5, 0.5),
          icon: gmaps.BitmapDescriptor.defaultMarkerWithHue(
            gmaps.BitmapDescriptor.hueAzure,
          ),
          infoWindow: const gmaps.InfoWindow(title: 'Livreur'),
        ),
    };

    final polylines = <gmaps.Polyline>{
      if (_state.route.isNotEmpty)
        gmaps.Polyline(
          polylineId: const gmaps.PolylineId('route'),
          points: _state.route
              .map((p) => gmaps.LatLng(p.lat, p.lng))
              .toList(),
          width: 5,
          color: Theme.of(context).colorScheme.primary,
          jointType: gmaps.JointType.round,
          startCap: gmaps.Cap.roundCap,   // ✅ constante statique
          endCap: gmaps.Cap.roundCap,     // ✅ constante statique
        ),
    };

    return Scaffold(
      body: Stack(
        children: [
          gmaps.GoogleMap(
            initialCameraPosition: gmaps.CameraPosition(
              target: gmaps.LatLng(
                widget.destinationLat,
                widget.destinationLng,
              ),
              zoom: 14,
            ),
            markers: markers,
            polylines: polylines,
            myLocationEnabled: false,
            myLocationButtonEnabled: false,
            zoomControlsEnabled: false,
            compassEnabled: false,
            mapToolbarEnabled: false,
            onMapCreated: (controller) {
              _mapController = controller;
              _fitBounds();
            },
          ),

          // ---------- Top bar ----------
          SafeArea(
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Row(
                children: [
                  _circleButton(
                    icon: Icons.arrow_back_rounded,
                    onTap: () => Navigator.of(context).pop(),
                  ),
                  const Spacer(),
                  _wsBadge(),
                ],
              ),
            ),
          ),

          // ---------- Bottom ETA card ----------
          Positioned(
            left: 0,
            right: 0,
            bottom: 0,
            child: _EtaCard(
              status: _state.orderStatus,
              etaMinutes: _state.etaMinutes,
              address: widget.address,
              hasCourier: _state.courier != null,
            ),
          ),
        ],
      ),
    );
  }

  Widget _circleButton({required IconData icon, required VoidCallback onTap}) {
    return Material(
      color: Colors.white,
      shape: const CircleBorder(),
      elevation: 3,
      child: InkWell(
        onTap: onTap,
        customBorder: const CircleBorder(),
        child: Padding(
          padding: const EdgeInsets.all(10),
          child: Icon(icon, size: 22),
        ),
      ),
    );
  }

  Widget _wsBadge() {
    final color = _wsConnected ? Colors.green : Colors.orange;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(20),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withOpacity(0.08),
            blurRadius: 6,
          ),
        ],
      ),
      child: Row(
        children: [
          Container(
            width: 8,
            height: 8,
            decoration: BoxDecoration(color: color, shape: BoxShape.circle),
          ),
          const SizedBox(width: 6),
          Text(
            _wsConnected ? 'Direct' : 'Reconnexion...',
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w700,
              color: color,
            ),
          ),
        ],
      ),
    );
  }
}

class _EtaCard extends StatelessWidget {
  final String? status;
  final int etaMinutes;
  final String address;
  final bool hasCourier;

  const _EtaCard({
    required this.status,
    required this.etaMinutes,
    required this.address,
    required this.hasCourier,
  });

  String get _statusLabel {
    switch (status) {
      case 'CREATED':
        return 'Commande reçue';
      case 'ACCEPTED_BY_RESTAURANT':
        return 'En préparation';
      case 'ASSIGNING_DRIVER':
        return 'Recherche d\'un livreur';
      case 'DRIVER_ACCEPTED':
        return 'Livreur en route vers le restaurant';
      case 'ARRIVED_AT_STORE':
        return 'Livreur au restaurant';
      case 'PICKED_UP':
        return 'En route vers vous';
      case 'DELIVERED':
        return 'Livrée';
      case 'CANCELLED':
        return 'Annulée';
      default:
        return 'Suivi en cours';
    }
  }

  IconData get _statusIcon {
    switch (status) {
      case 'DELIVERED':
        return Icons.check_circle_rounded;
      case 'CANCELLED':
        return Icons.cancel_rounded;
      case 'PICKED_UP':
        return Icons.delivery_dining_rounded;
      case 'ARRIVED_AT_STORE':
        return Icons.storefront_rounded;
      default:
        return Icons.restaurant_rounded;
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Container(
      margin: const EdgeInsets.all(12),
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(20),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withOpacity(0.08),
            blurRadius: 20,
            offset: const Offset(0, 6),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: theme.colorScheme.primary.withOpacity(0.1),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Icon(_statusIcon, color: theme.colorScheme.primary),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      _statusLabel,
                      style: theme.textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      address,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontSize: 12,
                        color: Colors.grey.shade600,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          if (status != 'DELIVERED' && status != 'CANCELLED') ...[
            const SizedBox(height: 14),
            Container(
              padding: const EdgeInsets.symmetric(
                horizontal: 14,
                vertical: 10,
              ),
              decoration: BoxDecoration(
                color: Colors.grey.shade50,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Row(
                children: [
                  const Icon(Icons.access_time_rounded, size: 18),
                  const SizedBox(width: 8),
                  Text(
                    hasCourier
                        ? 'Arrivée estimée dans '
                        : 'Estimation initiale : ',
                    style: TextStyle(
                      fontSize: 13,
                      color: Colors.grey.shade700,
                    ),
                  ),
                  Text(
                    '$etaMinutes min',
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w800,
                      color: theme.colorScheme.primary,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }
}
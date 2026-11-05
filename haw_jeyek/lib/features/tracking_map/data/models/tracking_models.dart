class LatLngPoint {
  final double lat;
  final double lng;
  const LatLngPoint(this.lat, this.lng);
}

class CourierSnapshot {
  final double lat;
  final double lng;
  final double heading;
  final DateTime at;

  const CourierSnapshot({
    required this.lat,
    required this.lng,
    required this.heading,
    required this.at,
  });
}

class TrackingState {
  final CourierSnapshot? courier;
  final String? orderStatus;
  final int etaMinutes;
  final List<LatLngPoint> route;

  const TrackingState({
    this.courier,
    this.orderStatus,
    this.etaMinutes = 0,
    this.route = const [],
  });

  TrackingState copyWith({
    CourierSnapshot? courier,
    String? orderStatus,
    int? etaMinutes,
    List<LatLngPoint>? route,
  }) {
    return TrackingState(
      courier: courier ?? this.courier,
      orderStatus: orderStatus ?? this.orderStatus,
      etaMinutes: etaMinutes ?? this.etaMinutes,
      route: route ?? this.route,
    );
  }
}
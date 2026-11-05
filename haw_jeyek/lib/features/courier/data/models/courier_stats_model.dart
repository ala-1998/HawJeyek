class CourierStats {
  final bool isAvailable;
  final String? currentOrderId;
  final double ratingAvg;
  final int ratingCount;
  final double earningsToday;
  final int deliveriesToday;
  final int totalDeliveries;

  const CourierStats({
    required this.isAvailable,
    this.currentOrderId,
    this.ratingAvg = 0,
    this.ratingCount = 0,
    this.earningsToday = 0,
    this.deliveriesToday = 0,
    this.totalDeliveries = 0,
  });

  factory CourierStats.fromJson(Map<String, dynamic> json) {
    return CourierStats(
      isAvailable: json['isAvailable'] as bool? ?? false,
      currentOrderId: json['currentOrderId']?.toString(),
      ratingAvg: (json['ratingAvg'] as num?)?.toDouble() ?? 0,
      ratingCount: (json['ratingCount'] as num?)?.toInt() ?? 0,
      earningsToday: (json['earningsToday'] as num?)?.toDouble() ?? 0,
      deliveriesToday: (json['deliveriesToday'] as num?)?.toInt() ?? 0,
      totalDeliveries: (json['totalDeliveries'] as num?)?.toInt() ?? 0,
    );
  }

  static const empty = CourierStats(isAvailable: false);
}

class PendingOrderOffer {
  final String orderId;
  final String reference;
  final String storeName;
  final String storeAddress;
  final double storeLat;
  final double storeLng;
  final String customerName;
  final String customerAddress;
  final double customerLat;
  final double customerLng;
  final int itemsCount;
  final double subtotal;
  final double deliveryFee;
  final double total;
  final int etaMinutes;
  final DateTime expiresAt;

  const PendingOrderOffer({
    required this.orderId,
    required this.reference,
    required this.storeName,
    required this.storeAddress,
    required this.storeLat,
    required this.storeLng,
    required this.customerName,
    required this.customerAddress,
    required this.customerLat,
    required this.customerLng,
    required this.itemsCount,
    required this.subtotal,
    required this.deliveryFee,
    required this.total,
    required this.etaMinutes,
    required this.expiresAt,
  });

  factory PendingOrderOffer.fromJson(Map<String, dynamic> json) {
    return PendingOrderOffer(
      orderId: (json['orderId'] ?? '').toString(),
      reference: (json['reference'] ?? '').toString(),
      storeName: (json['storeName'] ?? '').toString(),
      storeAddress: (json['storeAddress'] ?? '').toString(),
      storeLat: (json['storeLat'] as num?)?.toDouble() ?? 0,
      storeLng: (json['storeLng'] as num?)?.toDouble() ?? 0,
      customerName: (json['customerName'] ?? '').toString(),
      customerAddress: (json['customerAddress'] ?? '').toString(),
      customerLat: (json['customerLat'] as num?)?.toDouble() ?? 0,
      customerLng: (json['customerLng'] as num?)?.toDouble() ?? 0,
      itemsCount: (json['itemsCount'] as num?)?.toInt() ?? 0,
      subtotal: (json['subtotal'] as num?)?.toDouble() ?? 0,
      deliveryFee: (json['deliveryFee'] as num?)?.toDouble() ?? 0,
      total: (json['total'] as num?)?.toDouble() ?? 0,
      etaMinutes: (json['etaMinutes'] as num?)?.toInt() ?? 0,
      expiresAt: DateTime.fromMillisecondsSinceEpoch(
        (json['expiresAt'] as num?)?.toInt() ?? 0,
      ),
    );
  }
}
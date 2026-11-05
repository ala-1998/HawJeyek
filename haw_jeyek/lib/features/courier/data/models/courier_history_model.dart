class CourierDeliveryEntry {
  final String id;
  final String reference;
  final String storeName;
  final String storeImage;
  final String customerName;
  final double deliveryFee;
  final double total;
  final DateTime deliveredAt;
  final String address;

  const CourierDeliveryEntry({
    required this.id,
    required this.reference,
    required this.storeName,
    required this.storeImage,
    required this.customerName,
    required this.deliveryFee,
    required this.total,
    required this.deliveredAt,
    required this.address,
  });

  factory CourierDeliveryEntry.fromJson(Map<String, dynamic> json) {
    return CourierDeliveryEntry(
      id: (json['id'] ?? '').toString(),
      reference: (json['reference'] ?? '').toString(),
      storeName: (json['storeName'] ?? '').toString(),
      storeImage: (json['storeImage'] ?? '').toString(),
      customerName: (json['customerName'] ?? '').toString(),
      deliveryFee: (json['deliveryFee'] as num?)?.toDouble() ?? 0,
      total: (json['total'] as num?)?.toDouble() ?? 0,
      deliveredAt:
      DateTime.tryParse(json['deliveredAt']?.toString() ?? '') ??
          DateTime.now(),
      address: (json['address'] ?? '').toString(),
    );
  }
}

class CourierHistory {
  final String period;
  final int count;
  final double totalEarnings;
  final List<CourierDeliveryEntry> deliveries;

  const CourierHistory({
    required this.period,
    required this.count,
    required this.totalEarnings,
    required this.deliveries,
  });

  factory CourierHistory.fromJson(Map<String, dynamic> json) {
    return CourierHistory(
      period: (json['period'] ?? 'today').toString(),
      count: (json['count'] as num?)?.toInt() ?? 0,
      totalEarnings: (json['totalEarnings'] as num?)?.toDouble() ?? 0,
      deliveries: ((json['deliveries'] as List?) ?? const [])
          .map((e) =>
          CourierDeliveryEntry.fromJson(e as Map<String, dynamic>))
          .toList(),
    );
  }

  static const empty = CourierHistory(
    period: 'today',
    count: 0,
    totalEarnings: 0,
    deliveries: [],
  );
}
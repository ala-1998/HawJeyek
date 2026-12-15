class PromotionModel {
  final String id;
  final String storeId;
  final String storeName;
  final String title;
  final String subtitle;
  final String imageUrl;
  final String discountLabel;
  final bool isEnabled;
  final DateTime? startsAt;
  final DateTime? endsAt;

  PromotionModel({
    required this.id,
    required this.storeId,
    required this.storeName,
    required this.title,
    required this.subtitle,
    required this.imageUrl,
    required this.discountLabel,
    this.isEnabled = true,
    this.startsAt,
    this.endsAt,
  });

  factory PromotionModel.fromJson(Map<String, dynamic> json) {
    final rawStore = json['storeId'];
    final storeId = rawStore is Map
        ? (rawStore['_id'] ?? '').toString()
        : (rawStore ?? '').toString();
    final storeName = rawStore is Map
        ? (rawStore['name'] ?? '').toString()
        : '';

    return PromotionModel(
      id: (json['_id'] ?? json['id'] ?? '').toString(),
      storeId: storeId,
      storeName: storeName,
      title: json['title'] as String? ?? '',
      subtitle: json['subtitle'] as String? ?? '',
      imageUrl: json['imageUrl'] as String? ?? '',
      discountLabel: json['discountLabel'] as String? ?? '',
      isEnabled: json['isActive'] as bool? ?? true,
      startsAt: json['startsAt'] != null
          ? DateTime.tryParse(json['startsAt'].toString())
          : null,
      endsAt: json['endsAt'] != null
          ? DateTime.tryParse(json['endsAt'].toString())
          : null,
    );
  }

  bool get isActive {
    final now = DateTime.now();
    if (!isEnabled) return false;
    if (startsAt != null && startsAt!.isAfter(now)) return false;
    if (endsAt != null && endsAt!.isBefore(now)) return false;
    return true;
  }
}

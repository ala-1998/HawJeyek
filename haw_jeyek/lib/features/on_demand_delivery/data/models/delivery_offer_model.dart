class DeliveryOfferModel {
  final String id;
  final String deliveryId;
  final String courierId;
  final String courierName;
  final double? courierRating;
  final String? courierAvatar;
  final double amount;
  final String? message;
  final String status;
  final DateTime createdAt;

  const DeliveryOfferModel({
    required this.id,
    required this.deliveryId,
    required this.courierId,
    required this.courierName,
    this.courierRating,
    this.courierAvatar,
    required this.amount,
    this.message,
    required this.status,
    required this.createdAt,
  });

  factory DeliveryOfferModel.fromJson(Map<String, dynamic> json) {
    final courier = json['courierId'];
    final courierMap = courier is Map
        ? Map<String, dynamic>.from(courier)
        : const <String, dynamic>{};
    final delivery = json['deliveryId'];
    final deliveryId = delivery is Map
        ? (delivery['_id'] ?? delivery['id'] ?? '').toString()
        : (delivery ?? '').toString();
    final rating =
        json['courierRating'] ??
        courierMap['ratingAvg'] ??
        courierMap['rating'];
    final avatar =
        json['courierAvatar'] ?? courierMap['avatar'] ?? courierMap['image'];
    final amount = json['amount'];
    final createdAt = DateTime.tryParse(json['createdAt']?.toString() ?? '');
    if (amount is! num || createdAt == null) {
      throw const FormatException('Offre de livraison invalide.');
    }

    return DeliveryOfferModel(
      id: (json['_id'] ?? json['id'] ?? '').toString(),
      deliveryId: deliveryId,
      courierId: courier is Map
          ? (courierMap['_id'] ?? courierMap['id'] ?? '').toString()
          : (courier ?? '').toString(),
      courierName: (json['courierName'] ?? courierMap['name'] ?? 'Livreur')
          .toString(),
      courierRating: rating is num ? rating.toDouble() : null,
      courierAvatar: avatar?.toString(),
      amount: amount.toDouble(),
      message: json['message']?.toString(),
      status: (json['status'] ?? 'pending').toString(),
      createdAt: createdAt,
    );
  }

  Map<String, dynamic> toJson() => {
    '_id': id,
    'deliveryId': deliveryId,
    'courierId': courierId,
    'courierName': courierName,
    'courierRating': courierRating,
    'courierAvatar': courierAvatar,
    'amount': amount,
    'message': message,
    'status': status,
    'createdAt': createdAt.toIso8601String(),
  };
}

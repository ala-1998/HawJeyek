class MerchantOrderItemSummary {
  final String name;
  final int quantity;
  final double totalPrice;

  const MerchantOrderItemSummary({
    required this.name,
    required this.quantity,
    required this.totalPrice,
  });

  factory MerchantOrderItemSummary.fromJson(Map<String, dynamic> json) {
    return MerchantOrderItemSummary(
      name: (json['name'] ?? '').toString(),
      quantity: (json['quantity'] as num?)?.toInt() ?? 1,
      totalPrice: (json['totalPrice'] as num?)?.toDouble() ?? 0,
    );
  }
}

class MerchantOrderSummary {
  final String id;
  final String reference;
  final String status;
  final double subtotal;
  final double deliveryFee;
  final double total;
  final int etaMinutes;
  final DateTime createdAt;
  final List<MerchantOrderItemSummary> items;
  final String? customerName;
  final String? customerPhone;
  final String? courierName;
  final String? courierPhone;
  final String deliveryAddress;
  final String? storeName;
  final String? storeId;
  final int? prepTimeMinutes;

  const MerchantOrderSummary({
    required this.id,
    required this.reference,
    required this.status,
    required this.subtotal,
    required this.deliveryFee,
    required this.total,
    required this.etaMinutes,
    required this.createdAt,
    required this.items,
    this.customerName,
    this.customerPhone,
    this.courierName,
    this.courierPhone,
    this.deliveryAddress = '',
    this.storeName,
    this.storeId,
    this.prepTimeMinutes,
  });

  factory MerchantOrderSummary.fromJson(Map<String, dynamic> json) {
    final customer = json['customerId'];
    final courier = json['courierId'];
    final store = json['storeId'];
    final addr = json['deliveryAddress'];

    return MerchantOrderSummary(
      id: (json['_id'] ?? json['id'] ?? '').toString(),
      reference: (json['reference'] ?? '').toString(),
      status: (json['status'] ?? 'CREATED').toString(),
      subtotal: (json['subtotal'] as num?)?.toDouble() ?? 0,
      deliveryFee: (json['deliveryFee'] as num?)?.toDouble() ?? 0,
      total: (json['total'] as num?)?.toDouble() ?? 0,
      etaMinutes: (json['etaMinutes'] as num?)?.toInt() ?? 0,
      createdAt: DateTime.tryParse(json['createdAt']?.toString() ?? '') ??
          DateTime.now(),
      items: ((json['items'] as List?) ?? const [])
          .map((e) =>
          MerchantOrderItemSummary.fromJson(e as Map<String, dynamic>))
          .toList(),
      customerName: customer is Map ? customer['name']?.toString() : null,
      customerPhone: customer is Map ? customer['phone']?.toString() : null,
      courierName: courier is Map ? courier['name']?.toString() : null,
      courierPhone: courier is Map ? courier['phone']?.toString() : null,
      deliveryAddress: addr is Map ? (addr['address']?.toString() ?? '') : '',
      storeName: store is Map ? store['name']?.toString() : null,
      storeId: store is Map ? store['_id']?.toString() : null,
      prepTimeMinutes: (json['prepTimeMinutes'] as num?)?.toInt(),
    );
  }

  bool get isNew => status == 'CREATED';
  bool get isAccepted => status == 'ACCEPTED_BY_RESTAURANT';
  bool get isAssigning => status == 'ASSIGNING_DRIVER';
  bool get isDriverAccepted => status == 'DRIVER_ACCEPTED';
  bool get isArrived => status == 'ARRIVED_AT_STORE';
  bool get isPickedUp => status == 'PICKED_UP';
  bool get isDelivered => status == 'DELIVERED';
  bool get isCancelled => status == 'CANCELLED';
  bool get needsPrepConfirmation => status == 'DRIVER_ACCEPTED';
  bool get isActive => !isDelivered && !isCancelled;

  int get totalItems =>
      items.fold<int>(0, (sum, item) => sum + item.quantity);

  String get statusLabel {
    switch (status) {
      case 'CREATED':
        return 'Nouvelle';
      case 'ACCEPTED_BY_RESTAURANT':
        return 'En préparation';
      case 'ASSIGNING_DRIVER':
        return 'Recherche livreur';
      case 'DRIVER_ACCEPTED':
        return 'Livreur en route';
      case 'ARRIVED_AT_STORE':
        return 'Livreur arrivé';
      case 'PICKED_UP':
        return 'En livraison';
      case 'DELIVERED':
        return 'Livrée';
      case 'CANCELLED':
        return 'Annulée';
      default:
        return status;
    }
  }
}

class MerchantStore {
  final String id;
  final String name;
  final String? image;
  final String? category;
  final String? address;
  final bool isOpen;

  const MerchantStore({
    required this.id,
    required this.name,
    this.image,
    this.category,
    this.address,
    required this.isOpen,
  });

  factory MerchantStore.fromJson(Map<String, dynamic> json) {
    return MerchantStore(
      id: (json['_id'] ?? json['id'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      image: json['image']?.toString(),
      category: json['category']?.toString(),
      address: json['address']?.toString(),
      isOpen: json['isOpen'] as bool? ?? false,

    );
  }
}
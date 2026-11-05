class ClientOrderItemOption {
  final String name;
  final double price;

  const ClientOrderItemOption({required this.name, required this.price});

  factory ClientOrderItemOption.fromJson(Map<String, dynamic> json) {
    return ClientOrderItemOption(
      name: (json['name'] ?? '').toString(),
      price: (json['price'] as num?)?.toDouble() ?? 0,
    );
  }
}

class ClientOrderItem {
  final String menuItemId;
  final String name;
  final double unitPrice;
  final int quantity;
  final double totalPrice;
  final List<ClientOrderItemOption> selectedOptions;

  const ClientOrderItem({
    required this.menuItemId,
    required this.name,
    required this.unitPrice,
    required this.quantity,
    required this.totalPrice,
    required this.selectedOptions,
  });

  factory ClientOrderItem.fromJson(Map<String, dynamic> json) {
    return ClientOrderItem(
      menuItemId: (json['menuItemId'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      unitPrice: (json['unitPrice'] as num?)?.toDouble() ?? 0,
      quantity: (json['quantity'] as num?)?.toInt() ?? 1,
      totalPrice: (json['totalPrice'] as num?)?.toDouble() ?? 0,
      selectedOptions: ((json['selectedOptions'] as List?) ?? const [])
          .map((e) =>
          ClientOrderItemOption.fromJson(e as Map<String, dynamic>))
          .toList(),
    );
  }
}

class ClientOrderSummary {
  final String id;
  final String reference;
  final String status;
  final String storeId;
  final String? storeName;
  final String? storeImage;
  final String storeType;   // ✅ NOUVEAU : 'restaurant' | 'supermarket' | ...
  final double subtotal;
  final double deliveryFee;
  final double total;
  final int etaMinutes;
  final DateTime createdAt;
  final List<ClientOrderItem> items;
  final String deliveryAddress;
  final double deliveryLat;
  final double deliveryLng;
  final String? courierName;
  final String? courierPhone;
  final String paymentMethod;

  const ClientOrderSummary({
    required this.id,
    required this.reference,
    required this.status,
    required this.storeId,
    this.storeName,
    this.storeImage,
    this.storeType = 'restaurant',
    required this.subtotal,
    required this.deliveryFee,
    required this.total,
    required this.etaMinutes,
    required this.createdAt,
    required this.items,
    required this.deliveryAddress,
    required this.deliveryLat,
    required this.deliveryLng,
    this.courierName,
    this.courierPhone,
    this.paymentMethod = 'cash',
  });

  factory ClientOrderSummary.fromJson(Map<String, dynamic> json) {
    final store = json['storeId'];
    final courier = json['courierId'];
    final addr = json['deliveryAddress'];

    return ClientOrderSummary(
      id: (json['_id'] ?? json['id'] ?? '').toString(),
      reference: (json['reference'] ?? '').toString(),
      status: (json['status'] ?? 'CREATED').toString(),
      storeId: store is Map
          ? (store['_id']?.toString() ?? '')
          : (store?.toString() ?? ''),
      storeName: store is Map ? store['name']?.toString() : null,
      storeImage: store is Map ? store['image']?.toString() : null,
      storeType: store is Map
          ? (store['type']?.toString() ?? 'restaurant')
          : 'restaurant',
      subtotal: (json['subtotal'] as num?)?.toDouble() ?? 0,
      deliveryFee: (json['deliveryFee'] as num?)?.toDouble() ?? 0,
      total: (json['total'] as num?)?.toDouble() ?? 0,
      etaMinutes: (json['etaMinutes'] as num?)?.toInt() ?? 0,
      createdAt: DateTime.tryParse(json['createdAt']?.toString() ?? '') ??
          DateTime.now(),
      items: ((json['items'] as List?) ?? const [])
          .map((e) => ClientOrderItem.fromJson(e as Map<String, dynamic>))
          .toList(),
      deliveryAddress:
      addr is Map ? (addr['address']?.toString() ?? '') : '',
      deliveryLat: addr is Map ? (addr['lat'] as num?)?.toDouble() ?? 0 : 0,
      deliveryLng: addr is Map ? (addr['lng'] as num?)?.toDouble() ?? 0 : 0,
      courierName: courier is Map ? courier['name']?.toString() : null,
      courierPhone: courier is Map ? courier['phone']?.toString() : null,
      paymentMethod: (json['paymentMethod'] ?? 'cash').toString(),
    );
  }

  // ---------- Helpers ----------

  bool get isRestaurant => storeType == 'restaurant';

  bool get isDepot => !isRestaurant;

  bool get isDelivered => status == 'DELIVERED';
  bool get isCancelled => status == 'CANCELLED';
  bool get isActive => !isDelivered && !isCancelled;

  bool get canTrack =>
      status == 'ASSIGNING_DRIVER' ||
          status == 'DRIVER_ACCEPTED' ||
          status == 'ACCEPTED_BY_RESTAURANT' ||
          status == 'ARRIVED_AT_STORE' ||
          status == 'PICKED_UP';

  bool get canReorder => isDelivered || isCancelled;

  int get totalItems =>
      items.fold<int>(0, (sum, item) => sum + item.quantity);

  /// ✅ Label du commerce selon le type
  String get storeTypeLabel {
    switch (storeType) {
      case 'restaurant':
        return 'Restaurant';
      case 'supermarket':
        return 'Supermarché';
      case 'pharmacy':
        return 'Pharmacie';
      case 'bakery':
        return 'Boulangerie';
      case 'greengrocer':
        return 'Primeur';
      case 'shop':
        return 'Boutique';
      default:
        return 'Commerce';
    }
  }

  /// ✅ Label court pour la timeline
  String get storeShortLabel {
    switch (storeType) {
      case 'restaurant':
        return 'restaurant';
      case 'supermarket':
        return 'supermarché';
      case 'pharmacy':
        return 'pharmacie';
      case 'bakery':
        return 'boulangerie';
      case 'greengrocer':
        return 'primeur';
      case 'shop':
        return 'boutique';
      default:
        return 'commerce';
    }
  }

  /// ✅ Label du statut selon le type
  String get statusLabel {
    final isDepotOrder = isDepot;

    switch (status) {
      case 'CREATED':
        return 'Enregistrée';
      case 'ASSIGNING_DRIVER':
        return 'Recherche d\'un livreur';
      case 'DRIVER_ACCEPTED':
        return isDepotOrder
            ? 'Livreur en route vers le $storeShortLabel'
            : 'Livreur en route vers le restaurant';
      case 'ACCEPTED_BY_RESTAURANT':
        return isDepotOrder
            ? 'Prêt à récupérer'
            : 'En préparation';
      case 'ARRIVED_AT_STORE':
        return isDepotOrder
            ? 'Livreur au $storeShortLabel'
            : 'Livreur au restaurant';
      case 'PICKED_UP':
        return 'En cours de livraison';
      case 'DELIVERED':
        return 'Livrée';
      case 'CANCELLED':
        return 'Annulée';
      default:
        return status;
    }
  }

  ClientOrderSummary copyWith({String? status}) {
    return ClientOrderSummary(
      id: id,
      reference: reference,
      status: status ?? this.status,
      storeId: storeId,
      storeName: storeName,
      storeImage: storeImage,
      storeType: storeType,
      subtotal: subtotal,
      deliveryFee: deliveryFee,
      total: total,
      etaMinutes: etaMinutes,
      createdAt: createdAt,
      items: items,
      deliveryAddress: deliveryAddress,
      deliveryLat: deliveryLat,
      deliveryLng: deliveryLng,
      courierName: courierName,
      courierPhone: courierPhone,
      paymentMethod: paymentMethod,
    );
  }
}
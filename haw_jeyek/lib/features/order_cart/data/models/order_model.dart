class OrderItemModel {
  final String menuItemId;
  final String name;
  final double unitPrice;
  final int quantity;
  final List<({String name, double price})> selectedOptions;
  final double totalPrice;

  const OrderItemModel({
    required this.menuItemId,
    required this.name,
    required this.unitPrice,
    required this.quantity,
    required this.selectedOptions,
    required this.totalPrice,
  });

  factory OrderItemModel.fromJson(Map<String, dynamic> json) {
    return OrderItemModel(
      menuItemId: (json['menuItemId'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      unitPrice: (json['unitPrice'] as num?)?.toDouble() ?? 0,
      quantity: (json['quantity'] as num?)?.toInt() ?? 1,
      selectedOptions: ((json['selectedOptions'] as List?) ?? const [])
          .map((e) => (
      name: (e['name'] ?? '').toString(),
      price: (e['price'] as num?)?.toDouble() ?? 0,
      ))
          .toList(),
      totalPrice: (json['totalPrice'] as num?)?.toDouble() ?? 0,
    );
  }
}

class OrderModel {
  final String id;
  final String reference;
  final String storeId;
  final String status;
  final double subtotal;
  final double deliveryFee;
  final double total;
  final int etaMinutes;
  final List<OrderItemModel> items;
  final DateTime createdAt;

  const OrderModel({
    required this.id,
    required this.reference,
    required this.storeId,
    required this.status,
    required this.subtotal,
    required this.deliveryFee,
    required this.total,
    required this.etaMinutes,
    required this.items,
    required this.createdAt,
  });

  factory OrderModel.fromJson(Map<String, dynamic> json) {
    return OrderModel(
      id: (json['_id'] ?? json['id'] ?? '').toString(),
      reference: (json['reference'] ?? '').toString(),
      storeId: (json['storeId'] ?? '').toString(),
      status: (json['status'] ?? 'CREATED').toString(),
      subtotal: (json['subtotal'] as num?)?.toDouble() ?? 0,
      deliveryFee: (json['deliveryFee'] as num?)?.toDouble() ?? 0,
      total: (json['total'] as num?)?.toDouble() ?? 0,
      etaMinutes: (json['etaMinutes'] as num?)?.toInt() ?? 0,
      items: ((json['items'] as List?) ?? const [])
          .map((e) => OrderItemModel.fromJson(e as Map<String, dynamic>))
          .toList(),
      createdAt: DateTime.tryParse(json['createdAt']?.toString() ?? '') ??
          DateTime.now(),
    );
  }
}
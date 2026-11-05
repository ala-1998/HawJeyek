import '../../../home_restaurant/data/models/store_model.dart';

class MerchantMenuItemModel {
  final String id;
  final String storeId;
  final String name;
  final String description;
  final double price;
  final String image;
  final String category;
  final bool isAvailable;
  final List<MenuOptionGroup> options;

  const MerchantMenuItemModel({
    required this.id,
    required this.storeId,
    required this.name,
    required this.description,
    required this.price,
    required this.image,
    required this.category,
    required this.isAvailable,
    required this.options,
  });

  factory MerchantMenuItemModel.fromJson(Map<String, dynamic> json) {
    return MerchantMenuItemModel(
      id: (json['_id'] ?? json['id'] ?? '').toString(),
      storeId: (json['storeId'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      description: (json['description'] ?? '').toString(),
      price: (json['price'] as num?)?.toDouble() ?? 0,
      image: (json['image'] ?? '').toString(),
      category: (json['category'] ?? 'general').toString(),
      isAvailable: json['isAvailable'] as bool? ?? true,
      options: ((json['options'] as List?) ?? const [])
          .map((e) => MenuOptionGroup.fromJson(e as Map<String, dynamic>))
          .toList(),
    );
  }

  MerchantMenuItemModel copyWith({
    String? name,
    String? description,
    double? price,
    String? image,
    String? category,
    bool? isAvailable,
  }) {
    return MerchantMenuItemModel(
      id: id,
      storeId: storeId,
      name: name ?? this.name,
      description: description ?? this.description,
      price: price ?? this.price,
      image: image ?? this.image,
      category: category ?? this.category,
      isAvailable: isAvailable ?? this.isAvailable,
      options: options,
    );
  }
}
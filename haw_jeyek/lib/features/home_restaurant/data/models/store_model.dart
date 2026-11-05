class StoreModel {
  final String id;
  final String name;
  final String description;
  final String image;
  final String category;
  final String type;   // ✅ NOUVEAU
  final double rating;
  final double deliveryFee;
  final int deliveryTimeMin;
  final bool isOpen;

  const StoreModel({
    required this.id,
    required this.name,
    required this.description,
    required this.image,
    required this.category,
    this.type = 'restaurant',   // ✅ AJOUTÉ
    required this.rating,
    required this.deliveryFee,
    required this.deliveryTimeMin,
    required this.isOpen,
  });

  factory StoreModel.fromJson(Map<String, dynamic> json) {
    return StoreModel(
      id: (json['_id'] ?? json['id'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      description: (json['description'] ?? '').toString(),
      image: (json['image'] ?? '').toString(),
      category: (json['category'] ?? 'general').toString(),
      type: (json['type'] ?? 'restaurant').toString(),   // ✅ AJOUTÉ
      rating: (json['rating'] as num?)?.toDouble() ?? 0,
      deliveryFee: (json['deliveryFee'] as num?)?.toDouble() ?? 0,
      deliveryTimeMin: (json['deliveryTimeMin'] as num?)?.toInt() ?? 0,
      isOpen: json['isOpen'] as bool? ?? true,
    );
  }
}

class MenuOptionChoice {
  final String name;
  final double price;

  const MenuOptionChoice({required this.name, required this.price});

  factory MenuOptionChoice.fromJson(Map<String, dynamic> json) {
    return MenuOptionChoice(
      name: (json['name'] ?? '').toString(),
      price: (json['price'] as num?)?.toDouble() ?? 0,
    );
  }
}

class MenuOptionGroup {
  final String name;
  final bool required;
  final bool multiSelect;
  final List<MenuOptionChoice> choices;

  const MenuOptionGroup({
    required this.name,
    required this.required,
    required this.multiSelect,
    required this.choices,
  });

  factory MenuOptionGroup.fromJson(Map<String, dynamic> json) {
    return MenuOptionGroup(
      name: (json['name'] ?? '').toString(),
      required: json['required'] as bool? ?? false,
      multiSelect: json['multiSelect'] as bool? ?? false,
      choices: ((json['choices'] as List?) ?? const [])
          .map((e) => MenuOptionChoice.fromJson(e as Map<String, dynamic>))
          .toList(),
    );
  }
}

class MenuItemModel {
  final String id;
  final String name;
  final String description;
  final double price;
  final String image;
  final String category;
  final List<MenuOptionGroup> options;

  const MenuItemModel({
    required this.id,
    required this.name,
    required this.description,
    required this.price,
    required this.image,
    required this.category,
    required this.options,
  });

  factory MenuItemModel.fromJson(Map<String, dynamic> json) {
    return MenuItemModel(
      id: (json['_id'] ?? json['id'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      description: (json['description'] ?? '').toString(),
      price: (json['price'] as num?)?.toDouble() ?? 0,
      image: (json['image'] ?? '').toString(),
      category: (json['category'] ?? 'general').toString(),
      options: ((json['options'] as List?) ?? const [])
          .map((e) => MenuOptionGroup.fromJson(e as Map<String, dynamic>))
          .toList(),
    );
  }
}
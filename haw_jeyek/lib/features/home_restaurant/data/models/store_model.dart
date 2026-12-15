class StoreModel {
  final String id;
  final String name;
  final String description;
  final String image;
  final String category;
  final String type; // ✅ NOUVEAU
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
    this.type = 'restaurant', // ✅ AJOUTÉ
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
      type: (json['type'] ?? 'restaurant').toString(), // ✅ AJOUTÉ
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
  final bool isActive;

  const MenuOptionChoice({
    required this.name,
    required this.price,
    this.isActive = true,
  });

  factory MenuOptionChoice.fromJson(Map<String, dynamic> json) {
    return MenuOptionChoice(
      name: (json['name'] ?? '').toString(),
      price: (json['price'] as num?)?.toDouble() ?? 0,
      isActive: json['isActive'] as bool? ?? true,
    );
  }
}

class MenuOptionGroup {
  final String name;
  final bool required;
  final bool multiSelect;
  final int minSelectable;
  final int maxSelectable;
  final List<MenuOptionChoice> choices;

  const MenuOptionGroup({
    required this.name,
    required this.required,
    required this.multiSelect,
    required this.choices,
    this.minSelectable = 0,
    this.maxSelectable = 1,
  });

  factory MenuOptionGroup.fromJson(Map<String, dynamic> json) {
    final required = json['required'] as bool? ?? false;
    final multiSelect = json['multiSelect'] as bool? ?? false;
    final choices = ((json['choices'] as List?) ?? const [])
        .map((e) => MenuOptionChoice.fromJson(e as Map<String, dynamic>))
        .toList();

    return MenuOptionGroup(
      name: (json['name'] ?? '').toString(),
      required: required,
      multiSelect: multiSelect,
      minSelectable:
          (json['minSelectable'] as num?)?.toInt() ?? (required ? 1 : 0),
      maxSelectable:
          (json['maxSelectable'] as num?)?.toInt() ??
          (multiSelect ? choices.where((choice) => choice.isActive).length : 1),
      choices: choices,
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
  final MenuItemPromo? promo;

  const MenuItemModel({
    required this.id,
    required this.name,
    required this.description,
    required this.price,
    required this.image,
    required this.category,
    required this.options,
    this.promo,
  });

  factory MenuItemModel.fromJson(Map<String, dynamic> json) {
    final rawPromo = json['promo'];
    final promo = rawPromo is Map
        ? MenuItemPromo.fromJson(Map<String, dynamic>.from(rawPromo))
        : rawPromo is bool && rawPromo
        ? MenuItemPromo(
            price: (json['promoPrice'] as num?)?.toDouble() ?? 0,
            isActive: true,
          )
        : null;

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
      promo: promo,
    );
  }

  bool get hasActivePromo =>
      promo != null &&
      promo!.isActive &&
      promo!.price > 0 &&
      promo!.price < price;

  MenuItemModel withPromo(MenuItemPromo? value) => MenuItemModel(
    id: id,
    name: name,
    description: description,
    price: price,
    image: image,
    category: category,
    options: options,
    promo: value,
  );
}

class MenuItemPromo {
  final double price;
  final bool isActive;

  const MenuItemPromo({required this.price, required this.isActive});

  factory MenuItemPromo.fromJson(Map<String, dynamic> json) => MenuItemPromo(
    price: (json['price'] as num?)?.toDouble() ?? 0,
    isActive: json['isActive'] as bool? ?? false,
  );
}

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../../core/network/api_service.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../order_cart/presentation/providers/cart_provider.dart';
import '../../../order_cart/presentation/widgets/cart_floating_button.dart';
import '../../../home_restaurant/data/models/store_model.dart';

class ShopListScreen extends StatefulWidget {
  const ShopListScreen({super.key});

  @override
  State<ShopListScreen> createState() => _ShopListScreenState();
}

class _ShopListScreenState extends State<ShopListScreen> {
  final ApiService _api = ApiService();
  final TextEditingController _searchCtrl = TextEditingController();

  static const List<({String type, String label, IconData icon})> _types = [
    (type: 'all', label: 'Tout', icon: Icons.apps_rounded),
    (
      type: 'supermarket',
      label: 'Supermarché',
      icon: Icons.shopping_cart_rounded,
    ),
    (type: 'pharmacy', label: 'Pharmacie', icon: Icons.local_pharmacy_rounded),
    (type: 'bakery', label: 'Boulangerie', icon: Icons.bakery_dining_rounded),
    (type: 'greengrocer', label: 'Primeur', icon: Icons.eco_rounded),
    (type: 'shop', label: 'Boutique', icon: Icons.store_rounded),
  ];

  String _selectedType = 'all';
  List<_ShopItem> _items = const [];
  List<_DepotInfo> _depots = const [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });

    try {
      // Récupère les catégories (pour les infos dépôt)
      final catsRes = await _api.dio.get('/categories');
      final catsList = (catsRes.data['data'] as List?) ?? const [];
      final depots = catsList.map((e) {
        final m = e as Map<String, dynamic>;
        return _DepotInfo(
          type: m['type'].toString(),
          name: m['name'].toString(),
          emoji: m['emoji'].toString(),
          deliveryFee: (m['deliveryFee'] as num?)?.toDouble() ?? 3,
          deliveryTimeMin: (m['deliveryTimeMin'] as num?)?.toInt() ?? 30,
          depotId: m['depotId'].toString(),
        );
      }).toList();

      // Récupère les items (tous ou filtrés)
      final typesToFetch = _selectedType == 'all'
          ? _types.where((t) => t.type != 'all').map((t) => t.type).toList()
          : [_selectedType];

      final List<_ShopItem> allItems = [];
      for (final type in typesToFetch) {
        try {
          final res = await _api.dio.get('/categories/$type/items');
          final items = (res.data['data']['items'] as List?) ?? const [];
          for (final e in items) {
            final m = e as Map<String, dynamic>;
            allItems.add(
              _ShopItem(
                id: m['_id'].toString(),
                name: m['name'].toString(),
                description: (m['description'] ?? '').toString(),
                price: (m['price'] as num?)?.toDouble() ?? 0,
                image: (m['image'] ?? '').toString(),
                type: type,
              ),
            );
          }
        } catch (_) {}
      }

      // Filtre par recherche
      final search = _searchCtrl.text.trim().toLowerCase();
      final filtered = search.isEmpty
          ? allItems
          : allItems
                .where(
                  (i) =>
                      i.name.toLowerCase().contains(search) ||
                      i.description.toLowerCase().contains(search),
                )
                .toList();

      if (!mounted) return;
      setState(() {
        _depots = depots;
        _items = filtered;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.toString();
        _loading = false;
      });
    }
  }

  _DepotInfo? _depotFor(String type) {
    try {
      return _depots.firstWhere((d) => d.type == type);
    } catch (_) {
      return null;
    }
  }

  void _addToCart(_ShopItem item) {
    final cart = context.read<CartProvider>();
    final depot = _depotFor(item.type);
    if (depot == null) return;

    // Vérifie le panier (même dépôt)
    if (!cart.isEmpty && !cart.isFromStore(depot.depotId)) {
      _confirmReplaceCart(item, depot);
      return;
    }

    _doAdd(item, depot);
  }

  Future<void> _confirmReplaceCart(_ShopItem item, _DepotInfo depot) async {
    final confirm = await showDialog<bool>(
      context: context,
      builder: (_) => AlertDialog(
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppRadius.lg),
        ),
        title: const Text(
          'Panier existant',
          style: TextStyle(fontWeight: FontWeight.w900),
        ),
        content: const Text(
          'Votre panier contient des articles d\'un autre commerce. Le vider ?',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Annuler'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: AppColors.black),
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Remplacer'),
          ),
        ],
      ),
    );
    if (confirm != true || !mounted) return;
    context.read<CartProvider>().clear();
    _doAdd(item, depot);
  }

  void _doAdd(_ShopItem item, _DepotInfo depot) {
    try {
      final menuItem = MenuItemModel(
        id: item.id,
        name: item.name,
        description: item.description,
        price: item.price,
        image: item.image,
        category: item.type,
        options: const [],
      );

      context.read<CartProvider>().addItem(
        storeId: depot.depotId,
        storeName: depot.name,
        menuItem: menuItem,
        selectedOptions: const [],
      );

      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Row(
            children: [
              const Icon(
                Icons.check_circle_rounded,
                color: AppColors.success,
                size: 20,
              ),
              const SizedBox(width: 10),
              Expanded(child: Text('${item.name} ajouté')),
            ],
          ),
          backgroundColor: AppColors.black,
          duration: const Duration(seconds: 1),
        ),
      );
    } catch (e) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('Erreur : $e'),
          backgroundColor: AppColors.danger,
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.bg,
      floatingActionButton: const CartFloatingButton(),
      body: SafeArea(
        child: Column(
          children: [
            // Header
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 16, 20, 12),
              child: Row(
                children: [
                  const Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Boutiques',
                          style: TextStyle(
                            fontSize: 22,
                            fontWeight: FontWeight.w900,
                            height: 1.1,
                          ),
                        ),
                        SizedBox(height: 2),
                        Text(
                          'Tout ce dont vous avez besoin',
                          style: TextStyle(
                            fontSize: 12,
                            color: AppColors.textTertiary,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ],
                    ),
                  ),
                  Container(
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: const Icon(
                      Icons.notifications_none_rounded,
                      color: AppColors.textPrimary,
                    ),
                  ),
                ],
              ),
            ),

            // Search
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 20),
              child: TextField(
                controller: _searchCtrl,
                textInputAction: TextInputAction.search,
                onSubmitted: (_) => _load(),
                decoration: InputDecoration(
                  hintText: 'Rechercher un article...',
                  prefixIcon: const Icon(Icons.search_rounded),
                  suffixIcon: GestureDetector(
                    onTap: _load,
                    child: Container(
                      margin: const EdgeInsets.all(6),
                      decoration: BoxDecoration(
                        color: AppColors.black,
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: const Icon(
                        Icons.arrow_forward_rounded,
                        color: AppColors.yellow,
                        size: 20,
                      ),
                    ),
                  ),
                ),
              ),
            ),
            const SizedBox(height: 12),

            // Tabs filtres
            SizedBox(
              height: 44,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: 20),
                itemCount: _types.length,
                separatorBuilder: (_, _) => const SizedBox(width: 8),
                itemBuilder: (_, i) {
                  final t = _types[i];
                  final selected = t.type == _selectedType;
                  return GestureDetector(
                    onTap: () {
                      if (selected) return;
                      setState(() => _selectedType = t.type);
                      _load();
                    },
                    child: AnimatedContainer(
                      duration: const Duration(milliseconds: 180),
                      padding: const EdgeInsets.symmetric(horizontal: 16),
                      decoration: BoxDecoration(
                        color: selected ? AppColors.black : Colors.white,
                        borderRadius: BorderRadius.circular(AppRadius.pill),
                      ),
                      child: Row(
                        children: [
                          Icon(
                            t.icon,
                            size: 16,
                            color: selected
                                ? AppColors.yellow
                                : AppColors.textPrimary,
                          ),
                          const SizedBox(width: 6),
                          Center(
                            child: Text(
                              t.label,
                              style: TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w800,
                                color: selected
                                    ? AppColors.yellow
                                    : AppColors.textPrimary,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  );
                },
              ),
            ),
            const SizedBox(height: 12),

            // Contenu
            Expanded(child: _buildBody()),
          ],
        ),
      ),
    );
  }

  Widget _buildBody() {
    if (_loading) {
      return const Center(
        child: CircularProgressIndicator(color: AppColors.orangeDark),
      );
    }

    if (_error != null) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(
                Icons.error_outline_rounded,
                size: 52,
                color: AppColors.danger,
              ),
              const SizedBox(height: 12),
              Text(_error!, textAlign: TextAlign.center),
              const SizedBox(height: 16),
              FilledButton(
                onPressed: _load,
                style: FilledButton.styleFrom(
                  backgroundColor: AppColors.black,
                  minimumSize: const Size(160, 48),
                ),
                child: const Text('Réessayer'),
              ),
            ],
          ),
        ),
      );
    }

    if (_items.isEmpty) {
      return ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        children: [
          SizedBox(height: MediaQuery.of(context).size.height * 0.12),
          Center(
            child: Column(
              children: [
                Container(
                  padding: const EdgeInsets.all(24),
                  decoration: BoxDecoration(
                    color: AppColors.yellow.withValues(alpha: 0.15),
                    shape: BoxShape.circle,
                  ),
                  child: const Icon(
                    Icons.shopping_bag_outlined,
                    size: 48,
                    color: AppColors.orangeDark,
                  ),
                ),
                const SizedBox(height: 16),
                const Text(
                  'Aucun article disponible\npour cette catégorie.',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    color: AppColors.textSecondary,
                    fontSize: 14,
                    height: 1.5,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
            ),
          ),
        ],
      );
    }

    return RefreshIndicator(
      onRefresh: _load,
      color: AppColors.orangeDark,
      child: ListView.builder(
        padding: const EdgeInsets.fromLTRB(20, 4, 20, 16),
        itemCount: _items.length,
        itemBuilder: (_, i) {
          final item = _items[i];
          final depot = _depotFor(item.type);
          return Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: _ItemCard(
              item: item,
              depot: depot,
              onAdd: () => _addToCart(item),
            ),
          );
        },
      ),
    );
  }
}

// ---------- Data classes ----------

class _DepotInfo {
  final String type;
  final String name;
  final String emoji;
  final double deliveryFee;
  final int deliveryTimeMin;
  final String depotId;

  const _DepotInfo({
    required this.type,
    required this.name,
    required this.emoji,
    required this.deliveryFee,
    required this.deliveryTimeMin,
    required this.depotId,
  });
}

class _ShopItem {
  final String id;
  final String name;
  final String description;
  final double price;
  final String image;
  final String type;

  const _ShopItem({
    required this.id,
    required this.name,
    required this.description,
    required this.price,
    required this.image,
    required this.type,
  });
}

// ---------- Item Card ----------

class _ItemCard extends StatelessWidget {
  final _ShopItem item;
  final _DepotInfo? depot;
  final VoidCallback onAdd;

  const _ItemCard({
    required this.item,
    required this.depot,
    required this.onAdd,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(AppRadius.lg),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Badge catégorie
          if (depot != null)
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
              decoration: BoxDecoration(
                color: AppColors.yellow.withValues(alpha: 0.2),
                borderRadius: BorderRadius.circular(6),
              ),
              child: Text(
                '${depot!.emoji} ${depot!.name}',
                style: const TextStyle(
                  fontSize: 10,
                  fontWeight: FontWeight.w900,
                  color: AppColors.orangeDark,
                ),
              ),
            ),
          const SizedBox(height: 8),
          Row(
            children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(12),
                child: SizedBox(
                  width: 76,
                  height: 76,
                  child: item.image.isNotEmpty
                      ? Image.network(
                          item.image,
                          fit: BoxFit.cover,
                          errorBuilder: (_, _, _) => _fallback(),
                        )
                      : _fallback(),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      item.name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontWeight: FontWeight.w900,
                        fontSize: 15,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      item.description,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 12,
                        color: AppColors.textSecondary,
                        height: 1.3,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        Text(
                          '${item.price.toStringAsFixed(2)} DT',
                          style: const TextStyle(
                            fontWeight: FontWeight.w900,
                            fontSize: 15,
                            color: AppColors.orangeDark,
                          ),
                        ),
                        const Spacer(),
                        GestureDetector(
                          onTap: onAdd,
                          child: Container(
                            width: 38,
                            height: 38,
                            decoration: BoxDecoration(
                              gradient: AppColors.brandGradient,
                              borderRadius: BorderRadius.circular(12),
                              boxShadow: AppShadow.yellowGlow,
                            ),
                            child: const Icon(
                              Icons.add_rounded,
                              color: Colors.black,
                              size: 22,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _fallback() {
    return Container(
      color: AppColors.surface,
      child: const Icon(
        Icons.shopping_bag_outlined,
        color: AppColors.textTertiary,
      ),
    );
  }
}

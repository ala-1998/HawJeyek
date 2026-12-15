import 'dart:async';

import 'package:flutter_test/flutter_test.dart';
import 'package:haw_jeyek/core/network/api_service.dart';
import 'package:haw_jeyek/features/home_restaurant/data/repositories/store_repository.dart';
import 'package:haw_jeyek/features/order_cart/data/repositories/order_repository.dart';
import 'package:haw_jeyek/features/order_cart/presentation/providers/cart_provider.dart';
import 'package:integration_test/integration_test.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets(
    'creates a cash order and receives courier acceptance in real time',
    (_) async {
      final api = ApiService();
      final token = await api.getToken();
      if (token == null || token.isEmpty) {
        fail('Aucun token client enregistré sur cet émulateur.');
      }

      final identityResponse = await api.dio.get<Map<String, dynamic>>(
        '/auth/me',
      );
      final identity = identityResponse.data?['user'] as Map<String, dynamic>?;
      if (identity?['role'] != 'client') {
        fail('La session enregistrée sur cet émulateur n’est pas un client.');
      }

      final connected = Completer<void>();
      final socket = io.io(
        ApiService.baseUrl.replaceFirst('/api', ''),
        io.OptionBuilder()
            .setTransports(['websocket'])
            .disableAutoConnect()
            .setAuth({'token': token})
            .enableReconnection()
            .build(),
      );
      socket.onConnect((_) {
        if (!connected.isCompleted) connected.complete();
      });
      socket.onConnectError((error) {
        if (!connected.isCompleted) {
          connected.completeError(
            StateError('Connexion Socket.IO refusée: $error'),
          );
        }
      });

      try {
        socket.connect();
        await connected.future.timeout(const Duration(seconds: 15));

        final storeRepository = StoreRepository();
        final stores = await storeRepository.fetchNearbyStores();
        final candidates = stores.where((store) => store.isOpen).toList()
          ..sort((a, b) {
            if (a.name.toLowerCase() == 'pizza test') return -1;
            if (b.name.toLowerCase() == 'pizza test') return 1;
            return a.name.compareTo(b.name);
          });
        final cart = CartProvider();
        var itemAdded = false;

        for (final store in candidates) {
          final menu = await storeRepository.fetchStoreMenu(store.id);
          final eligibleItems = menu.menu.where(
            (item) => item.options.every((group) => !group.required),
          );
          if (eligibleItems.isEmpty) continue;

          cart.addItem(
            storeId: store.id,
            storeName: store.name,
            menuItem: eligibleItems.first,
            selectedOptions: const [],
          );
          itemAdded = true;
          break;
        }

        if (!itemAdded || cart.storeId == null) {
          fail('Aucun restaurant ouvert avec un article commandable.');
        }

        final order = await OrderRepository().createOrder(
          storeId: cart.storeId!,
          items: cart.toOrderPayload(),
          address: 'Rue de Test',
          lat: 36.8065,
          lng: 10.1815,
          paymentMethod: 'cash',
          notes: 'Commande de test automatisée',
        );
        expect(order.status, 'ASSIGNING_DRIVER');

        // Only non-sensitive order identifiers are printed for courier verification.
        // ignore: avoid_print
        print('E2E_ORDER_CREATED reference=${order.reference} id=${order.id}');

        final accepted = Completer<Map<String, dynamic>>();
        socket.on('order_status', (data) {
          final event = Map<String, dynamic>.from(data as Map);
          if (event['orderId'] == order.id &&
              (event['status'] == 'DRIVER_ACCEPTED' ||
                  event['status'] == 'ACCEPTED_BY_RESTAURANT') &&
              !accepted.isCompleted) {
            accepted.complete(event);
          }
        });
        socket.emit('join_order_room', {'orderId': order.id});

        final event = await accepted.future.timeout(
          const Duration(minutes: 2),
          onTimeout: () => throw TimeoutException(
            'Aucun changement de statut Socket.IO reçu après acceptation.',
          ),
        );
        expect([
          'DRIVER_ACCEPTED',
          'ACCEPTED_BY_RESTAURANT',
        ], contains(event['status']));
        // ignore: avoid_print
        print('E2E_ORDER_STATUS ${event['status']}');
      } finally {
        socket.disconnect();
        socket.dispose();
      }
    },
    timeout: const Timeout(Duration(minutes: 3)),
  );
}

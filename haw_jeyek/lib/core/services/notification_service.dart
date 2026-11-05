import 'dart:async';
import 'dart:convert';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';

import '../network/api_service.dart';

@pragma('vm:entry-point')
Future<void> _firebaseBackgroundHandler(RemoteMessage message) async {
  await Firebase.initializeApp();
  debugPrint('🔔 [BG] ${message.notification?.title}');
}

class NotificationService {
  NotificationService._internal();
  static final NotificationService instance = NotificationService._internal();

  // ✅ Lazy : ne sera créé qu'après Firebase.initializeApp()
  FirebaseMessaging? _messagingInstance;
  FirebaseMessaging get _messaging =>
      _messagingInstance ??= FirebaseMessaging.instance;

  final FlutterLocalNotificationsPlugin _local =
  FlutterLocalNotificationsPlugin();

  bool _initialized = false;
  StreamSubscription? _tokenSub;

  void Function(Map<String, dynamic> data)? onNotificationTap;

  static const AndroidNotificationChannel _channel = AndroidNotificationChannel(
    'hawjeyek_default',
    'HawJeyek Notifications',
    description: 'Notifications de commandes HawJeyek',
    importance: Importance.high,
    playSound: true,
  );

  Future<void> initialize() async {
    if (_initialized) return;

    try {
      await Firebase.initializeApp();

      // ✅ Demande de permission FCM
      final settings = await _messaging.requestPermission(
        alert: true,
        badge: true,
        sound: true,
        criticalAlert: false,
      );
      debugPrint('🔔 Permission: ${settings.authorizationStatus}');

      // ✅ NOUVEAU : Permission Android 13+ pour les notifications
      final androidImpl = _local
          .resolvePlatformSpecificImplementation<
          AndroidFlutterLocalNotificationsPlugin>();

      if (androidImpl != null) {
        final granted = await androidImpl.requestNotificationsPermission();
        debugPrint('🔔 Android 13+ notifications: $granted');
      }


      // Canal Android
      await _local
          .resolvePlatformSpecificImplementation<
          AndroidFlutterLocalNotificationsPlugin>()
          ?.createNotificationChannel(_channel);

      // Init local notifications
      const initAndroid = AndroidInitializationSettings('@mipmap/ic_launcher');
      const initIOS = DarwinInitializationSettings(
        requestAlertPermission: false,
        requestBadgePermission: false,
        requestSoundPermission: false,
      );

      await _local.initialize(
        const InitializationSettings(
          android: initAndroid,
          iOS: initIOS,
        ),
        onDidReceiveNotificationResponse: _handleLocalTap,
      );

      // Handler background
      FirebaseMessaging.onBackgroundMessage(_firebaseBackgroundHandler);

      // Handler foreground
      FirebaseMessaging.onMessage.listen(_handleForeground);

      // Handler tap quand app en arrière-plan
      FirebaseMessaging.onMessageOpenedApp.listen((msg) {
        debugPrint('🔔 [Tap BG] ${msg.data}');
        onNotificationTap?.call(msg.data);
      });

      // App ouverte depuis une notification (cold start)
      final initial = await _messaging.getInitialMessage();
      if (initial != null) {
        debugPrint('🔔 [Tap Cold] ${initial.data}');
        Future.delayed(const Duration(seconds: 1), () {
          onNotificationTap?.call(initial.data);
        });
      }

      // Token refresh
      _tokenSub = _messaging.onTokenRefresh.listen((token) {
        _sendTokenToBackend(token);
      });

      _initialized = true;
      debugPrint('✅ NotificationService initialisé');
    } catch (e) {
      debugPrint('❌ NotificationService init: $e');
    }
  }

  Future<void> registerToken() async {
    try {
      final token = await _messaging.getToken();
      if (token == null) return;
      await _sendTokenToBackend(token);
    } catch (e) {
      debugPrint('❌ registerToken: $e');
    }
  }

  Future<void> _sendTokenToBackend(String token) async {
    try {
      await ApiService().dio.post(
        '/notifications/register',
        data: {'token': token},
      );
      debugPrint('✅ FCM token enregistré');
    } catch (e) {
      debugPrint('❌ FCM token envoi: $e');
    }
  }

  Future<void> unregisterToken() async {
    try {
      await ApiService().dio.post('/notifications/unregister');
      await _messaging.deleteToken();
    } catch (_) {}
  }

  // ---------- Foreground ----------

  Future<void> _handleForeground(RemoteMessage message) async {
    final notif = message.notification;
    if (notif == null) return;

    await _local.show(
      notif.hashCode,
      notif.title,
      notif.body,
      NotificationDetails(
        android: AndroidNotificationDetails(
          _channel.id,
          _channel.name,
          channelDescription: _channel.description,
          importance: Importance.high,
          priority: Priority.high,
          icon: '@mipmap/ic_launcher',
        ),
        iOS: const DarwinNotificationDetails(
          presentAlert: true,
          presentBadge: true,
          presentSound: true,
        ),
      ),
      payload: jsonEncode(message.data),
    );
  }

  void _handleLocalTap(NotificationResponse response) {
    if (response.payload == null) return;
    try {
      final data = jsonDecode(response.payload!) as Map<String, dynamic>;
      onNotificationTap?.call(data);
    } catch (e) {
      debugPrint('❌ parse payload: $e');
    }
  }

  void dispose() {
    _tokenSub?.cancel();
  }
}
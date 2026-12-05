import '../global.css'

import Ionicons from '@expo/vector-icons/Ionicons'
import { Tabs } from 'expo-router/js-tabs'
import { AppProviders } from '@/features/core/data-access/app-providers'

export default function Layout() {
  return (
    <AppProviders>
      <AppTabs />
    </AppProviders>
  )
}

function AppTabs() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: '#090C12' },
        tabBarActiveTintColor: '#00F0FF',
        tabBarHideOnKeyboard: true,
        tabBarInactiveTintColor: '#64748B',
        tabBarStyle: {
          backgroundColor: '#0C1018',
          borderTopColor: '#1A2233',
          borderTopWidth: 1,
          height: 64,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
        },
      }}
    >
      <Tabs.Screen
        name="(wallet)"
        options={{
          tabBarIcon: ({ color, focused, size }) => (
            <Ionicons
              color={color as string}
              name={focused ? 'pulse' : 'pulse-outline'}
              size={size}
            />
          ),
          title: 'Pulse',
        }}
      />
      <Tabs.Screen
        name="alerts"
        options={{
          tabBarIcon: ({ color, focused, size }) => (
            <Ionicons
              color={color as string}
              name={focused ? 'notifications' : 'notifications-outline'}
              size={size}
            />
          ),
          title: 'Alerts',
        }}
      />
      <Tabs.Screen
        name="scan"
        options={{
          tabBarIcon: ({ color, focused, size }) => (
            <Ionicons
              color={color as string}
              name={focused ? 'scan' : 'scan-outline'}
              size={size}
            />
          ),
          title: 'Scan',
        }}
      />
      <Tabs.Screen name="tools" options={{ href: null }} />
      <Tabs.Screen name="settings" options={{ href: null }} />
    </Tabs>
  )
}

import { Tabs } from 'expo-router';
import { Pressable } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

// ===== TAB COLORS =====
const ACTIVE_COLOR = '#C2410C';   // active tab (icon + text)
const INACTIVE_COLOR = '#6B6B6B'; // inactive tab (icon + text)

// Ripple/bubble effect remove karne wala button
// (file ke upar define hai, taaki har render pe naya component na bane)
function CustomTabBarButton(props) {
    return (
        <Pressable
            {...props}
            android_ripple={{ color: 'transparent', borderless: false }}
        />
    );
}

export default function TabLayout() {
    return (
        <>
            <StatusBar style="dark" />

            <Tabs
                initialRouteName="home"
                screenOptions={{
                    headerShown: false,
                    tabBarActiveTintColor: ACTIVE_COLOR,
                    tabBarInactiveTintColor: INACTIVE_COLOR,

                    // Label ka color yahan nahi diya, taaki active/inactive ke hisaab se badle
                    tabBarLabelStyle: {
                        fontSize: 14,
                        fontWeight: '700',
                    },

                    tabBarStyle: {
                        backgroundColor: '#ffffff',
                        height: 85,
                        paddingTop: 8,
                        paddingBottom: 25,
                        borderTopWidth: 0,
                    },

                    tabBarButton: CustomTabBarButton,
                }}
            >
                {/* HOME */}
                <Tabs.Screen
                    name="home"
                    options={{
                        title: 'Home',
                        tabBarIcon: ({ color, focused }) => (
                            <Ionicons
                                name={focused ? 'home' : 'home-outline'}
                                size={24}
                                color={color}
                            />
                        ),
                    }}
                />

                {/* CATEGORIES */}
                <Tabs.Screen
                    name="categories"
                    options={{
                        title: 'Categories',
                        tabBarIcon: ({ color, focused }) => (
                            <Ionicons
                                name={focused ? 'grid' : 'grid-outline'}
                                size={24}
                                color={color}
                            />
                        ),
                    }}
                />

                {/* SEARCH */}
                <Tabs.Screen
                    name="search"
                    options={{
                        title: 'Search',
                        tabBarIcon: ({ color, focused }) => (
                            <Ionicons
                                name={focused ? 'search' : 'search-outline'}
                                size={24}
                                color={color}
                            />
                        ),
                    }}
                />

                {/* OFFERS */}
                <Tabs.Screen
                    name="offers"
                    options={{
                        title: 'Offers',
                        tabBarIcon: ({ color, focused }) => (
                            <MaterialCommunityIcons
                                name={focused ? 'ticket-percent' : 'ticket-percent-outline'}
                                size={24}
                                color={color}
                            />
                        ),
                    }}
                />

                {/* BAG */}
                <Tabs.Screen
                    name="bag"
                    options={{
                        title: 'Bag',
                        tabBarIcon: ({ color, focused }) => (
                            <Ionicons
                                name={focused ? 'bag' : 'bag-outline'}
                                size={24}
                                color={color}
                            />
                        ),
                    }}
                />
            </Tabs>
        </>
    );
}
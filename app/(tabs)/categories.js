import { View, Text } from 'react-native'
import React from 'react'
import Category from '../../components/category'
import TopMenu from '../../components/topMenu'

const categories = () => {
    return (
        <View style={{ flex: 1 }}>
            {/* Components included start here*/}
            <TopMenu />
            <Category />
            {/* Components included end here*/}
        </View>
    )
}

export default categories
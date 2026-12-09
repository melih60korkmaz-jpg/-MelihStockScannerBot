import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { CommunityFeed } from '../../src/components/CommunityFeed';
import { HubBody } from '../messages/index';
import { GroupsBody } from '../messages/groups';
import { FriendsBody } from '../messages/friends';
import Contests from '../contests/index';
import { colors, rounds } from '../../src/lib/theme';

const SECTIONS = [['feed', 'Akış'], ['explore', 'Keşif'], ['messages', 'Mesajlar'], ['groups', 'Gruplar'], ['rooms', 'Odalar'], ['friends', 'Arkadaşlar'], ['clubs', 'Kulüpler'], ['contests', 'Yarışmalar']] as const;
type Section = typeof SECTIONS[number][0];
/** Sekme kalabalığını azaltmak için 4 ana bölüm; Sohbet ve Kulüpler kendi alt başlıklarını ikinci satırda gösterir. */
const GROUPS: { k: string; l: string; children: Section[] }[] = [
  { k: 'feed', l: 'Akış', children: ['feed'] },
  { k: 'chat', l: 'Sohbet', children: ['messages', 'groups', 'friends'] }, { k: 'contests', l: 'Yarışmalar', children: ['contests'] }];
const LABEL = Object.fromEntries(SECTIONS) as Record<Section, string>;

/** Alt sekme: Topluluk — akış, sohbet (mesaj/grup/arkadaş) ve yarışmalar. */
export default function Community() {
  const { section, t } = useLocalSearchParams<{ section?: string; t?: string }>();
  const [sec, setSec] = useState<Section>('feed');
  // Keşif, Odalar ve Kulüpler bu sekmeden kaldırıldı; eski bağlantılar ilgili ana bölüme düşer
  const REMAP: Record<string, Section> = { explore: 'feed', rooms: 'groups', clubs: 'feed' };
  useEffect(() => { if (section && SECTIONS.some(([k]) => k === section)) setSec(REMAP[section] ?? (section as Section)); }, [section, t]); // eslint-disable-line react-hooks/exhaustive-deps
  const grp = GROUPS.find((g) => g.children.includes(sec)) ?? GROUPS[0];
  const pill = (on: boolean, small = false) => ({ minHeight: small ? 30 : 36, paddingHorizontal: small ? 12 : 16, borderRadius: rounds.pill, justifyContent: 'center' as const, backgroundColor: on ? (small ? colors.tint : colors.brand) : colors.lavenderTint });
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 12, height: 50, alignItems: 'center' }}>
        {GROUPS.map((g) => { const on = grp.k === g.k; return (
          <Pressable key={g.k} onPress={() => setSec(g.children[0])} accessibilityRole="tab" accessibilityState={{ selected: on }} style={pill(on)}>
            <Text style={{ color: on ? colors.onBrand : colors.ink, fontSize: 14, fontWeight: '600' }}>{g.l}</Text>
          </Pressable>); })}
      </View>
      {grp.children.length > 1 && (
        <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingBottom: 6, flexWrap: 'wrap' }}>
          {grp.children.map((k) => { const on = sec === k; return (
            <Pressable key={k} onPress={() => setSec(k)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={pill(on, true)}>
              <Text style={{ color: colors.ink, fontSize: 13, fontWeight: on ? '700' : '500' }}>{LABEL[k]}</Text>
            </Pressable>); })}
        </View>)}
      <View style={{ flex: 1 }}>
        {sec === 'feed' && <CommunityFeed />}
        {sec === 'messages' && <HubBody embedded />}
        {sec === 'groups' && <GroupsBody embedded />}
        {sec === 'friends' && <FriendsBody embedded />}
        {sec === 'contests' && <Contests />}
      </View>
    </View>
  );
}

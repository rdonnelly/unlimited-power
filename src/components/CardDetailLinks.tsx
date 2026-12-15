import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { openURL } from 'src/utils/OpenURL';

import { LinkButton } from '@components/LinkButton';
import type { Card } from '@data/Card';

type CardDetailLinksProps = {
  card: Card;
};

function CardDetailLinks({ card }: CardDetailLinksProps) {
  return (
    <View style={styles.container}>
      <LinkButton
        size="small"
        onPress={() => openURL(`https://starwarsunlimited.com${card.url}`)}
      >
        Open on Official Card Database
      </LinkButton>
      <LinkButton
        size="small"
        onPress={() =>
          openURL(
            `https://swudb.com/card/${card.setCode}/${String(card.cardNumber).padStart(3, '0')}/`,
          )
        }
      >
        Open on SWUDB.com
      </LinkButton>
      <LinkButton
        size="small"
        onPress={() =>
          openURL(
            `https://swuforge.com/cards/${card.setCode}/${String(card.cardNumber)}/`,
          )
        }
      >
        Open on SWU Forge
      </LinkButton>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 16,
    paddingHorizontal: 16,
    width: '100%',
  },
});

const memoCardDetailLinks = memo<CardDetailLinksProps>(CardDetailLinks);
export { memoCardDetailLinks as CardDetailLinks };

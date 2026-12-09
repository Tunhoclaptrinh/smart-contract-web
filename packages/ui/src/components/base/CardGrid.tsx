import { uiText } from "../../i18n";
import { Row, Col } from "antd";
import { EmptyState } from "./EmptyState";
import { LoadingState } from "./LoadingState";
import { CardGridProps } from "./types";
export function CardGrid<T = Record<string, unknown>>({
  data = [],
  loading = false,
  renderCard,
  emptyTitle = uiText("empty.noData"),
  emptyDescription = uiText("empty.noItems"),
  colProps = {
    xs: 24,
    sm: 12,
    md: 8,
    lg: 6,
  },
  gutter = [16, 16],
  keyExtractor,
}: CardGridProps<T>) {
  if (loading) {
    return <LoadingState tip={uiText("loading.list")} />;
  }
  if (!data || data.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }
  return (
    <Row gutter={gutter}>
      {data.map((item, index) => {
        const key = keyExtractor
          ? keyExtractor(item, index)
          : String(
              (item as Record<string, unknown>).id ||
                (item as Record<string, unknown>)._id ||
                index,
            );
        return (
          <Col key={key} {...colProps}>
            {renderCard(item, index)}
          </Col>
        );
      })}
    </Row>
  );
}

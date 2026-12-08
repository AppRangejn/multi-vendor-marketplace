import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  DISPUTE_RESOLUTION,
  DISPUTE_RULES,
  DISPUTE_STATUS,
  type DisputeResolution,
  type DisputeStatus,
  REFUND_LIMITS,
} from '#common/constants/index.js';
import { PaginationMetaDto } from '#common/dto/paginated-response.dto.js';
import { PaginationQueryDto } from '#common/dto/pagination-query.dto.js';
import type { Dispute } from '#generated/prisma/client.js';
import { RefundLineDto } from '#modules/orders/dto/order-input.dto.js';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class OpenDisputeDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  sellerOrderId: string;

  @ApiProperty({ maxLength: DISPUTE_RULES.REASON_MAX_LENGTH })
  @Transform(trim)
  @IsString()
  @Length(1, DISPUTE_RULES.REASON_MAX_LENGTH)
  reason: string;
}

export class DisputeListQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: Object.values(DISPUTE_STATUS) })
  @IsOptional()
  @IsIn(Object.values(DISPUTE_STATUS))
  status?: DisputeStatus;
}

export class ResolveDisputeDto {
  @ApiProperty({ enum: Object.values(DISPUTE_RESOLUTION) })
  @IsIn(Object.values(DISPUTE_RESOLUTION))
  resolution: DisputeResolution;

  @ApiProperty({ maxLength: DISPUTE_RULES.NOTE_MAX_LENGTH })
  @Transform(trim)
  @IsString()
  @Length(1, DISPUTE_RULES.NOTE_MAX_LENGTH)
  note: string;

  @ApiPropertyOptional({
    type: [RefundLineDto],
    description: 'Required for PARTIAL_REFUND, ignored otherwise',
  })
  @ValidateIf(
    (dto: ResolveDisputeDto) =>
      dto.resolution === DISPUTE_RESOLUTION.PARTIAL_REFUND,
  )
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(REFUND_LIMITS.MAX_LINES)
  @ArrayUnique((line: RefundLineDto) => line.itemId)
  @ValidateNested({ each: true })
  @Type(() => RefundLineDto)
  items?: RefundLineDto[];

  @ApiPropertyOptional({ description: 'Return refunded items to stock' })
  @IsOptional()
  @IsBoolean()
  restock?: boolean;
}

export class DisputeDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty({ format: 'uuid' }) sellerOrderId: string;
  @ApiProperty({ format: 'uuid' }) orderId: string;
  @ApiProperty({ format: 'uuid' }) sellerId: string;
  @ApiProperty({ format: 'uuid' }) customerId: string;
  @ApiProperty({ enum: Object.values(DISPUTE_STATUS) }) status: DisputeStatus;
  @ApiProperty() reason: string;
  @ApiProperty({
    enum: Object.values(DISPUTE_RESOLUTION),
    nullable: true,
    type: String,
  })
  resolution: DisputeResolution | null;
  @ApiProperty({ nullable: true, type: Number, description: 'Minor units' })
  refundAmount: number | null;
  @ApiProperty({ nullable: true, type: String }) resolutionNote: string | null;
  @ApiProperty({ nullable: true, type: Date }) resolvedAt: Date | null;
  @ApiProperty() createdAt: Date;
  @ApiProperty() updatedAt: Date;

  static from(dispute: DisputeWithOrder): DisputeDto {
    return {
      id: dispute.id,
      sellerOrderId: dispute.sellerOrderId,
      orderId: dispute.sellerOrder.orderId,
      sellerId: dispute.sellerOrder.sellerId,
      customerId: dispute.openedById,
      status: dispute.status,
      reason: dispute.reason,
      resolution: dispute.resolution,
      refundAmount: dispute.refundAmount,
      resolutionNote: dispute.resolutionNote,
      resolvedAt: dispute.resolvedAt,
      createdAt: dispute.createdAt,
      updatedAt: dispute.updatedAt,
    };
  }
}

export type DisputeWithOrder = Dispute & {
  sellerOrder: { orderId: string; sellerId: string };
};

export class DisputeListDto {
  @ApiProperty({ type: [DisputeDto] }) items: DisputeDto[];
  @ApiProperty({ type: PaginationMetaDto }) meta: PaginationMetaDto;
}

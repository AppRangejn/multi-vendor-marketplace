import { ApiProperty } from '@nestjs/swagger';
import {
  SELLER_APPLICATION_STATUS,
  type SellerApplicationStatus,
} from '#common/constants/index.js';
import { PaginationMetaDto } from '#common/dto/paginated-response.dto.js';
import type { SellerProfile } from '#generated/prisma/client.js';

export class PublicSellerDto {
  @ApiProperty({ format: 'uuid' }) userId: string;
  @ApiProperty() storeName: string;
  @ApiProperty({ nullable: true, type: String }) description: string | null;
  @ApiProperty() since: Date;

  static from(profile: SellerProfile): PublicSellerDto {
    return {
      userId: profile.userId,
      storeName: profile.storeName,
      description: profile.description,
      since: profile.reviewedAt ?? profile.createdAt,
    };
  }
}

export class SellerApplicationDto {
  @ApiProperty({ format: 'uuid' }) userId: string;
  @ApiProperty() storeName: string;
  @ApiProperty({ nullable: true, type: String }) description: string | null;
  @ApiProperty({ enum: Object.values(SELLER_APPLICATION_STATUS) })
  status: SellerApplicationStatus;
  @ApiProperty({ nullable: true, type: String }) rejectReason: string | null;
  @ApiProperty({ nullable: true, type: Date }) reviewedAt: Date | null;
  @ApiProperty() createdAt: Date;

  static from(profile: SellerProfile): SellerApplicationDto {
    return {
      userId: profile.userId,
      storeName: profile.storeName,
      description: profile.description,
      status: profile.status,
      rejectReason: profile.rejectReason,
      reviewedAt: profile.reviewedAt,
      createdAt: profile.createdAt,
    };
  }
}

export class ApplicantDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty() email: string;
  @ApiProperty() name: string;
}

export class AdminSellerApplicationDto extends SellerApplicationDto {
  @ApiProperty({ type: ApplicantDto }) user: ApplicantDto;
  @ApiProperty({ format: 'uuid', nullable: true, type: String })
  reviewedById: string | null;
}

export class AdminSellerApplicationListDto {
  @ApiProperty({ type: [AdminSellerApplicationDto] })
  items: AdminSellerApplicationDto[];
  @ApiProperty({ type: PaginationMetaDto }) meta: PaginationMetaDto;
}
